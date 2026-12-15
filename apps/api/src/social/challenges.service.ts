import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { parse } from "../common/validate";
import { addDays, isoDate, todayIst } from "../common/billing";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { RewardsService } from "../rewards/rewards.service";
import { visitsBetween, withActiveMembership, withRanks, xpBetween } from "./progress";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a yyyy-mm-dd date").refine((s) => !Number.isNaN(Date.parse(s + "T00:00:00Z")), "Not a real date");
export const challengeSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  metric: z.enum(["visits", "xp"]),
  target: z.number().int().min(1).max(100000),
  startDate: day, endDate: day,
  rewardXp: z.number().int().min(0).max(100000).default(0),
  rewardCoins: z.number().int().min(0).max(100000).default(0),
}).refine((c) => c.endDate >= c.startDate, { message: "End date can't be before the start", path: ["endDate"] })
  .refine((c) => c.rewardXp + c.rewardCoins > 0, { message: "Give the challenge an XP or coin reward", path: ["rewardXp"] });
export const challengeEdit = z.object({ name: z.string().trim().min(3).max(80).optional(), description: z.string().trim().max(500).nullable().optional() });

type C = { id: string; name: string; description: string | null; metric: string; target: number; startDate: Date; endDate: Date; rewardXp: number; rewardCoins: number; cancelledAt: Date | null; settledAt: Date | null };
export type ChallengeState = "upcoming" | "running" | "ended" | "cancelled";
export function stateOf(c: Pick<C, "startDate" | "endDate" | "cancelledAt">, today = todayIst()): ChallengeState {
  if (c.cancelledAt) return "cancelled";
  return today < c.startDate ? "upcoming" : today <= c.endDate ? "running" : "ended";
}

@Injectable()
export class ChallengesService {
  private log = new Logger("Challenges");
  constructor(private prisma: PrismaService, private audit: AuditService, private notes: NotificationsService, private rewards: RewardsService) {}

  /** Progress of the given people in a challenge, from attendance or the XP ledger, clipped to the challenge dates. */
  async progress(c: Pick<C, "metric" | "startDate" | "endDate">, personIds: string[]) {
    if (!personIds.length) return new Map<string, number>();
    return c.metric === "visits" ? visitsBetween(this.prisma, personIds, c.startDate, c.endDate) : xpBetween(this.prisma, personIds, c.startDate, c.endDate);
  }

  private shape(c: C, extra: object = {}) {
    return { id: c.id, name: c.name, description: c.description, metric: c.metric, target: c.target, startDate: isoDate(c.startDate), endDate: isoDate(c.endDate), rewardXp: c.rewardXp, rewardCoins: c.rewardCoins, state: stateOf(c), settled: !!c.settledAt, ...extra };
  }

  // ---- member side (A14) ----
  async list(personId: string) {
    const since = addDays(todayIst(), -45);
    const rows = await this.prisma.challenge.findMany({ where: { cancelledAt: null, endDate: { gte: since } }, orderBy: [{ startDate: "asc" }], include: { _count: { select: { entries: true } }, entries: { where: { personId } } } });
    const active = (await withActiveMembership(this.prisma, [personId])).has(personId);
    const out = [];
    for (const c of rows) {
      const mine = c.entries[0];
      const live = mine && !c.settledAt ? (await this.progress(c, [personId])).get(personId) ?? 0 : null;
      const value = mine ? (mine.finalValue ?? live ?? 0) : null;
      out.push(this.shape(c, { joined: !!mine, participants: c._count.entries, myValue: value, rewarded: mine?.rewarded ?? false, canJoin: !mine && stateOf(c) === "upcoming" && active }));
    }
    return { canJoinAny: active, items: out.sort((a, b) => order(a.state) - order(b.state) || a.startDate.localeCompare(b.startDate)) };
  }

  async detail(personId: string, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id }, include: { entries: { include: { person: { select: { fullName: true, member: { select: { leaderboardVisible: true } } } } } } } });
    if (!c || c.cancelledAt) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    const ids = c.entries.map((e) => e.personId);
    const live = c.settledAt ? new Map<string, number>() : await this.progress(c, ids);
    const rows = c.entries.map((e) => ({
      personId: e.personId, isMe: e.personId === personId, value: e.finalValue ?? live.get(e.personId) ?? 0, done: false,
      name: e.personId === personId || e.person.member?.leaderboardVisible !== false ? e.person.fullName : "Private member",
    })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)).map((r) => ({ ...r, done: r.value >= c.target }));
    const mine = c.entries.find((e) => e.personId === personId);
    const active = (await withActiveMembership(this.prisma, [personId])).has(personId);
    return { ...this.shape(c, { joined: !!mine, participants: ids.length, myValue: rows.find((r) => r.isMe)?.value ?? null, rewarded: mine?.rewarded ?? false, canJoin: !mine && stateOf(c) === "upcoming" && active }), board: withRanks(rows) };
  }

  async join(personId: string, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c || c.cancelledAt) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    if (stateOf(c) !== "upcoming") throw new ConflictException({ code: "CHALLENGE_STARTED", message: "This challenge has already started, so it can't be joined" });
    if (!(await withActiveMembership(this.prisma, [personId])).has(personId)) throw new BadRequestException({ code: "NO_MEMBERSHIP", message: "You need an active membership to join a challenge" });
    await this.prisma.challengeEntry.upsert({ where: { challengeId_personId: { challengeId: id, personId } }, create: { challengeId: id, personId }, update: {} });
    return this.detail(personId, id);
  }

  async leave(personId: string, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    if (stateOf(c) !== "upcoming") throw new ConflictException({ code: "CHALLENGE_STARTED", message: "This challenge has started, so you can't leave it" });
    await this.prisma.challengeEntry.deleteMany({ where: { challengeId: id, personId } });
    return this.detail(personId, id);
  }

  // ---- admin side (B18) ----
  async adminList() {
    const rows = await this.prisma.challenge.findMany({ orderBy: { startDate: "desc" }, include: { _count: { select: { entries: true } } } });
    return rows.map((c) => this.shape(c, { participants: c._count.entries, locked: stateOf(c) !== "upcoming" }));
  }

  async adminDetail(id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id }, include: { entries: { include: { person: { select: { fullName: true, member: { select: { memberCode: true } } } } } } } });
    if (!c) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    const live = c.settledAt ? new Map<string, number>() : await this.progress(c, c.entries.map((e) => e.personId));
    const participants = c.entries.map((e) => ({ personId: e.personId, name: e.person.fullName, memberCode: e.person.member?.memberCode ?? null, joinedAt: e.joinedAt, value: e.finalValue ?? live.get(e.personId) ?? 0, rewarded: e.rewarded }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    return this.shape(c, { participants: participants.length, locked: stateOf(c) !== "upcoming", board: participants });
  }

  async create(actor: string, b: z.infer<typeof challengeSchema>, ip?: string) {
    if (new Date(b.endDate + "T00:00:00Z") < todayIst()) throw new BadRequestException({ code: "VALIDATION", message: "endDate: the challenge would already be over" });
    if (new Date(b.startDate + "T00:00:00Z") < todayIst()) throw new BadRequestException({ code: "VALIDATION", message: "startDate: a challenge must start today or later, because rules lock when it starts" });
    const c = await this.prisma.challenge.create({ data: { ...b, description: b.description ?? null, startDate: new Date(b.startDate + "T00:00:00Z"), endDate: new Date(b.endDate + "T00:00:00Z"), createdBy: actor } });
    await this.audit.log({ actorId: actor, action: "challenge.create", entityType: "challenge", entityId: c.id, after: b, ip });
    return this.adminDetail(c.id);
  }

  /** Before the start day everything can change. After it starts only the wording (name, description) can. */
  async update(actor: string, id: string, body: unknown, ip?: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    const locked = stateOf(c) !== "upcoming";
    const parsed = locked ? challengeEdit.strict().safeParse(body) : null;
    if (locked && !parsed!.success) throw new ConflictException({ code: "CHALLENGE_LOCKED", message: "The rules are locked once a challenge starts. You can only change the name and description, or cancel it." });
    const data = locked ? parsed!.data : (() => {
      const b = parse(challengeSchema, { ...this.shape(c), ...(body as object) });
      if (new Date(b.startDate + "T00:00:00Z") < todayIst()) throw new BadRequestException({ code: "VALIDATION", message: "startDate: a challenge must start today or later" });
      return { ...b, description: b.description ?? null, startDate: new Date(b.startDate + "T00:00:00Z"), endDate: new Date(b.endDate + "T00:00:00Z") };
    })();
    await this.prisma.challenge.update({ where: { id }, data: data as object });
    await this.audit.log({ actorId: actor, action: "challenge.edit", entityType: "challenge", entityId: id, before: this.shape(c), after: data, ip });
    return this.adminDetail(id);
  }

  async cancel(actor: string, id: string, ip?: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id }, include: { entries: true } });
    if (!c) throw new NotFoundException({ code: "NOT_FOUND", message: "Challenge not found" });
    if (c.cancelledAt) return this.adminDetail(id);
    if (c.settledAt) throw new ConflictException({ code: "CHALLENGE_SETTLED", message: "Rewards were already paid for this challenge" });
    await this.prisma.challenge.update({ where: { id }, data: { cancelledAt: new Date() } });
    for (const e of c.entries) await this.notes.notify({ personId: e.personId, type: "challenge", link: "/member/challenges", dedupeKey: `chc:${id}:${e.personId}`, title: `Challenge cancelled: ${c.name}` });
    await this.audit.log({ actorId: actor, action: "challenge.cancel", entityType: "challenge", entityId: id, ip });
    return this.adminDetail(id);
  }

  /** Pays out ended challenges once. Safe to call repeatedly: the first caller claims the challenge, everyone else sees it settled. */
  async settleDue(): Promise<number> {
    const due = await this.prisma.challenge.findMany({ where: { cancelledAt: null, settledAt: null, endDate: { lt: todayIst() } }, select: { id: true } });
    let n = 0;
    for (const { id } of due) if (await this.settle(id)) n++;
    return n;
  }

  private async settle(id: string): Promise<boolean> {
    const claim = await this.prisma.challenge.updateMany({ where: { id, settledAt: null, cancelledAt: null }, data: { settledAt: new Date() } });
    if (!claim.count) return false;
    try {
      const c = await this.prisma.challenge.findUniqueOrThrow({ where: { id }, include: { entries: true } });
      const vals = await this.progress(c, c.entries.map((e) => e.personId));
      const winners: string[] = [];
      for (const e of c.entries) {
        const v = vals.get(e.personId) ?? 0, won = v >= c.target;
        await this.prisma.challengeEntry.update({ where: { challengeId_personId: { challengeId: id, personId: e.personId } }, data: { finalValue: v, rewarded: won } });
        if (!won) continue;
        const key = `challenge:${id}`;
        if (await this.prisma.rewardLedger.count({ where: { personId: e.personId, key } })) { winners.push(e.personId); continue; }
        const rows = [] as { personId: string; kind: "xp" | "coin"; amount: number; key: string; reasonCode: string; note: string }[];
        if (c.rewardXp) rows.push({ personId: e.personId, kind: "xp", amount: c.rewardXp, key, reasonCode: "award", note: c.name });
        if (c.rewardCoins) rows.push({ personId: e.personId, kind: "coin", amount: c.rewardCoins, key, reasonCode: "award", note: c.name });
        await this.prisma.rewardLedger.createMany({ data: rows });
        winners.push(e.personId);
      }
      for (const pid of winners) {
        await this.rewards.reconcile(pid);
        const bits = [c.rewardXp && `${c.rewardXp} XP`, c.rewardCoins && `${c.rewardCoins} coins`].filter(Boolean).join(" and ");
        await this.notes.notify({ personId: pid, type: "challenge", link: "/member/challenges", dedupeKey: `chw:${id}:${pid}`, title: `You completed ${c.name}`, body: `You earned ${bits}.` });
      }
      for (const e of c.entries) if (!winners.includes(e.personId))
        await this.notes.notify({ personId: e.personId, type: "challenge", link: "/member/challenges", dedupeKey: `chw:${id}:${e.personId}`, email: false, title: `${c.name} has ended`, body: "You didn't reach the target this time." });
      await this.audit.log({ action: "challenge.settle", entityType: "challenge", entityId: id, after: { winners: winners.length, entries: c.entries.length } });
      return true;
    } catch (e) {
      // Release the claim so the next run retries; people already paid are skipped by their ledger rows.
      this.log.error(`settle ${id} failed: ${(e as Error).message}`);
      await this.prisma.challenge.update({ where: { id }, data: { settledAt: null } }).catch(() => {});
      return false;
    }
  }
}

const order = (s: string) => (s === "running" ? 0 : s === "upcoming" ? 1 : 2);
