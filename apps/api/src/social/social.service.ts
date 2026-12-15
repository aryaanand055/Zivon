import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { isoDate, todayIst } from "../common/billing";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CharacterService } from "../rewards/character.service";
import { RewardsService } from "../rewards/rewards.service";
import { Period, periodRange, visitsBetween, withActiveMembership, withRanks, xpBetween } from "./progress";

export const searchSchema = z.object({ q: z.string().trim().min(2, "Type at least 2 letters").max(60) });
export const requestSchema = z.object({ personId: z.string().uuid() });
export const boardSchema = z.object({ metric: z.enum(["visits", "xp", "streak"]).default("visits"), period: z.enum(["week", "month"]).default("week") });

const MAX_PENDING_OUT = 20;
const MAX_FRIENDS = 200;

@Injectable()
export class SocialService {
  constructor(private prisma: PrismaService, private notes: NotificationsService, private chars: CharacterService, private rewards: RewardsService) {}

  private async memberStats(ids: string[]) {
    const rows = await this.prisma.memberStats.findMany({ where: { personId: { in: ids } } });
    return new Map(rows.map((r) => [r.personId, r]));
  }

  /** Accepted friends as person ids. */
  private async friendIds(personId: string) {
    const rows = await this.prisma.friendship.findMany({ where: { status: "accepted", OR: [{ requesterId: personId }, { addresseeId: personId }] }, select: { requesterId: true, addresseeId: true } });
    return rows.map((r) => (r.requesterId === personId ? r.addresseeId : r.requesterId));
  }

  /** A: friends list plus requests in and out. */
  async overview(personId: string) {
    const rows = await this.prisma.friendship.findMany({
      where: { OR: [{ requesterId: personId }, { addresseeId: personId }], requester: { status: "active" }, addressee: { status: "active" } },
      include: { requester: { select: { id: true, fullName: true } }, addressee: { select: { id: true, fullName: true } } }, orderBy: { createdAt: "desc" },
    });
    const other = (r: (typeof rows)[number]) => (r.requesterId === personId ? r.addressee : r.requester);
    const stats = await this.memberStats(rows.map((r) => other(r).id));
    const shape = (r: (typeof rows)[number]) => ({ friendshipId: r.id, personId: other(r).id, name: other(r).fullName, level: stats.get(other(r).id)?.level ?? 1, since: r.respondedAt ?? r.createdAt });
    return {
      friends: rows.filter((r) => r.status === "accepted").map(shape).sort((a, b) => a.name.localeCompare(b.name)),
      incoming: rows.filter((r) => r.status === "pending" && r.addresseeId === personId).map(shape),
      outgoing: rows.filter((r) => r.status === "pending" && r.requesterId === personId).map(shape),
    };
  }

  /** A7a: search by name only. Private profiles and the member themselves are not listed. */
  async search(personId: string, q: string) {
    const found = await this.prisma.person.findMany({
      where: { kind: "member", status: "active", id: { not: personId }, fullName: { contains: q, mode: "insensitive" }, member: { profilePrivate: false } },
      select: { id: true, fullName: true }, orderBy: { fullName: "asc" }, take: 20,
    });
    const ids = found.map((f) => f.id);
    const [rels, stats] = await Promise.all([
      this.prisma.friendship.findMany({ where: { OR: [{ requesterId: personId, addresseeId: { in: ids } }, { addresseeId: personId, requesterId: { in: ids } }] } }),
      this.memberStats(ids),
    ]);
    return found.map((f) => {
      const r = rels.find((x) => x.requesterId === f.id || x.addresseeId === f.id);
      const relation = !r ? "none" : r.status === "accepted" ? "friends" : r.requesterId === personId ? "requested" : "incoming";
      return { personId: f.id, name: f.fullName, level: stats.get(f.id)?.level ?? 1, relation };
    });
  }

  async request(personId: string, targetId: string) {
    if (targetId === personId) throw new BadRequestException({ code: "SELF", message: "You can't add yourself" });
    const target = await this.prisma.person.findFirst({ where: { id: targetId, kind: "member", status: "active" }, select: { id: true, fullName: true, member: { select: { profilePrivate: true } } } });
    const existing = await this.prisma.friendship.findFirst({ where: { OR: [{ requesterId: personId, addresseeId: targetId }, { requesterId: targetId, addresseeId: personId }] } });
    if (existing?.status === "accepted") throw new ConflictException({ code: "ALREADY_FRIENDS", message: "You're already friends" });
    if (existing && existing.requesterId === personId) throw new ConflictException({ code: "ALREADY_REQUESTED", message: "You already sent a request" });
    // They asked first: sending a request back simply accepts theirs.
    if (existing) return this.accept(personId, existing.id);
    if (!target || target.member?.profilePrivate) throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    const [out, mine] = await Promise.all([this.prisma.friendship.count({ where: { requesterId: personId, status: "pending" } }), this.friendIds(personId)]);
    if (out >= MAX_PENDING_OUT) throw new BadRequestException({ code: "TOO_MANY_REQUESTS", message: `You can have ${MAX_PENDING_OUT} open requests at a time` });
    if (mine.length >= MAX_FRIENDS) throw new BadRequestException({ code: "TOO_MANY_FRIENDS", message: "Friend list is full" });
    await this.prisma.friendship.create({ data: { requesterId: personId, addresseeId: targetId } });
    const me = await this.prisma.person.findUnique({ where: { id: personId }, select: { fullName: true } });
    await this.notes.notify({ personId: targetId, type: "friend", link: "/member/friends", title: `${me?.fullName} sent you a friend request` });
    return { status: "requested" };
  }

  async accept(personId: string, friendshipId: string) {
    const f = await this.prisma.friendship.findUnique({ where: { id: friendshipId } });
    if (!f || f.status !== "pending" || (f.addresseeId !== personId && f.requesterId !== personId)) throw new NotFoundException({ code: "NOT_FOUND", message: "Request not found" });
    if (f.requesterId === personId) throw new BadRequestException({ code: "NOT_ADDRESSEE", message: "Only the person asked can accept" });
    await this.prisma.friendship.update({ where: { id: f.id }, data: { status: "accepted", respondedAt: new Date() } });
    const me = await this.prisma.person.findUnique({ where: { id: personId }, select: { fullName: true } });
    await this.notes.notify({ personId: f.requesterId, type: "friend", link: "/member/friends", title: `${me?.fullName} accepted your friend request` });
    return { status: "friends" };
  }

  /** Decline an incoming request, cancel an outgoing one, or remove a friend (the row is deleted; no one is told). */
  async removeRequest(personId: string, friendshipId: string) {
    const f = await this.prisma.friendship.findUnique({ where: { id: friendshipId } });
    if (!f || (f.addresseeId !== personId && f.requesterId !== personId)) throw new NotFoundException({ code: "NOT_FOUND", message: "Not found" });
    await this.prisma.friendship.delete({ where: { id: f.id } });
    return { removed: true };
  }

  /** A8: a friend's profile with an optional comparison. Attendance and measurements only if the friend allowed it. */
  async profile(personId: string, friendId: string) {
    const link = await this.prisma.friendship.findFirst({ where: { status: "accepted", OR: [{ requesterId: personId, addresseeId: friendId }, { requesterId: friendId, addresseeId: personId }] } });
    const p = link && (await this.prisma.person.findFirst({ where: { id: friendId, kind: "member", status: "active" }, select: { id: true, fullName: true, member: true } }));
    if (!p || !p.member) throw new NotFoundException({ code: "NOT_FOUND", message: "Friend not found" });
    const [mine, theirs] = await Promise.all([this.rewards.summary(personId), this.rewards.summary(friendId)]);
    const [char, achievements] = await Promise.all([
      this.chars.character(friendId),
      this.prisma.memberAchievement.findMany({ where: { personId: friendId }, include: { achievement: { select: { name: true, description: true } } }, orderBy: { achievedAt: "desc" } }),
    ]);
    const today = todayIst(), { from } = periodRange("month", today);
    const [attendance, measurement] = await Promise.all([
      p.member.attendanceVisibleToFriends
        ? this.prisma.attendanceSession.findMany({ where: { personId: friendId, status: { not: "voided" }, isFirstOfDay: true, day: { gte: from } }, select: { day: true }, orderBy: { day: "asc" } })
        : null,
      p.member.measurementsVisibleToFriends ? this.prisma.measurement.findFirst({ where: { personId: friendId }, orderBy: [{ measuredOn: "desc" }, { createdAt: "desc" }] }) : null,
    ]);
    const card = (s: typeof mine) => ({ level: s.level, xp: s.xp, visits: s.visitTotal, streakWeeks: s.streak.current, bestStreakWeeks: s.streak.longest });
    return {
      friendshipId: link!.id, personId: p.id, name: p.fullName, look: char.look, level: theirs.level, xpIntoLevel: theirs.xpIntoLevel, xpForNextLevel: theirs.xpForNextLevel,
      achievements: achievements.map((a) => ({ name: a.achievement.name, description: a.achievement.description, at: a.achievedAt })),
      compare: { me: card(mine), friend: card(theirs) },
      attendance: attendance ? { monthDays: attendance.map((a) => isoDate(a.day)), monthVisits: attendance.length } : null,
      measurements: measurement ? { on: isoDate(measurement.measuredOn), weightKg: measurement.weightKg, bodyFatPct: measurement.bodyFatPct, waistCm: measurement.waistCm } : null,
    };
  }

  /** A8b: friends-only ranking. Only members with an active membership and leaderboard visibility on are listed; you always see your own row if you qualify. */
  async leaderboard(personId: string, q: z.infer<typeof boardSchema>) {
    const ids = [personId, ...(await this.friendIds(personId))];
    const people = await this.prisma.person.findMany({ where: { id: { in: ids }, kind: "member", status: "active" }, select: { id: true, fullName: true, member: { select: { leaderboardVisible: true } } } });
    const active = await withActiveMembership(this.prisma, people.map((p) => p.id));
    const listed = people.filter((p) => active.has(p.id) && (p.id === personId || p.member?.leaderboardVisible !== false));
    const lids = listed.map((p) => p.id);
    const { from, to } = periodRange(q.period);
    const [stats, vals] = await Promise.all([
      this.memberStats(lids),
      q.metric === "visits" ? visitsBetween(this.prisma, lids, from, to) : q.metric === "xp" ? xpBetween(this.prisma, lids, from, to) : Promise.resolve(new Map<string, number>()),
    ]);
    const rows = listed.map((p) => ({
      personId: p.id, name: p.fullName, isMe: p.id === personId, level: stats.get(p.id)?.level ?? 1,
      value: q.metric === "streak" ? stats.get(p.id)?.currentStreakWeeks ?? 0 : vals.get(p.id) ?? 0,
    })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    const meRow = people.find((p) => p.id === personId);
    const note = !active.has(personId) ? "You need an active membership to earn rewards and appear on leaderboards."
      : meRow?.member?.leaderboardVisible === false ? "You're hidden from your friends' leaderboards. Turn visibility on in Privacy to be listed for them." : null;
    return { metric: q.metric, period: q.period, from: isoDate(from), to: isoDate(to), unit: q.metric === "visits" ? "visits" : q.metric === "xp" ? "XP" : "weeks", rows: withRanks(rows), note };
  }
}
