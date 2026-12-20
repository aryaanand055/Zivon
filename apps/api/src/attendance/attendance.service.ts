import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { addDays, isoDate, todayIst } from "../common/billing";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RewardsService } from "../rewards/rewards.service";
import { SettingsService } from "../settings/settings.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { AttendanceEvents, ScanEvent } from "./attendance.events";

type Tx = Prisma.TransactionClient;
type Actor = { id: string; role: string };
const BLOCKING_FLAGS = ["suspended", "archived", "no_membership"];
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const AUTO_VOID = "attendance_corrected";

const iso = z.string().datetime({ offset: true });
export const manualSchema = z.object({ personId: z.string().uuid(), checkInAt: iso, checkOutAt: iso.optional(), reason: z.string().trim().min(3).max(300) });
export const editSchema = z.object({ checkInAt: iso.optional(), checkOutAt: iso.optional(), reason: z.string().trim().min(3).max(300) });
export const reasonSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export const reviewSchema = z.object({ note: z.string().trim().max(300).optional() });

/** Local IST wall-clock fields of an instant, for opening-hours checks. */
function istParts(d: Date) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return { weekday: DAY_KEYS[ist.getUTCDay()], minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes() };
}
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

@Injectable()
export class AttendanceService {
  private log = new Logger("Attendance");
  constructor(private prisma: PrismaService, private audit: AuditService, private settings: SettingsService, private subs: SubscriptionsService, private events: AttendanceEvents, private rewards: RewardsService) {}

  // ---------- scan processing ----------

  /** Processes stored scans oldest first. Each scan is handled once; failures stay unprocessed and are retried. */
  async processPending(ids?: string[]) {
    const rows = await this.prisma.rawScanEvent.findMany({
      where: ids ? { id: { in: ids } } : { processedAt: null }, orderBy: { scannedAt: "asc" }, take: 500,
    });
    for (const r of rows) {
      try { await this.processRaw(r.id); }
      catch (e) {
        this.log.error(`scan ${r.id} failed: ${(e as Error).message}`);
        await this.prisma.rawScanEvent.update({ where: { id: r.id }, data: { processResult: `error: ${(e as Error).message}`.slice(0, 200) } });
      }
    }
  }

  /** When a device user ID is linked to a person, scans already sent under that ID (stored as unknown_user) are processed now, oldest first. */
  async backfillUnknown(deviceUserId: string) {
    const rows = await this.prisma.rawScanEvent.findMany({ where: { deviceUserId, processResult: "unknown_user" }, select: { id: true }, orderBy: { scannedAt: "asc" }, take: 500 });
    if (!rows.length) return 0;
    const ids = rows.map((r) => r.id);
    await this.prisma.rawScanEvent.updateMany({ where: { id: { in: ids } }, data: { processedAt: null, processResult: null } });
    await this.processPending(ids);
    return ids.length;
  }

  async processRaw(rawId: string) {
    const raw = await this.prisma.rawScanEvent.findUniqueOrThrow({ where: { id: rawId } });
    if (raw.processedAt) return raw.processResult;
    const finish = (result: string) => this.prisma.rawScanEvent.update({ where: { id: raw.id }, data: { processedAt: new Date(), processResult: result } }).then(() => result);

    const [member, staff] = await Promise.all([
      this.prisma.member.findUnique({ where: { deviceUserId: raw.deviceUserId }, select: { personId: true } }),
      this.prisma.staff.findUnique({ where: { deviceUserId: raw.deviceUserId }, select: { personId: true, active: true } }),
    ]);
    const personId = staff?.personId ?? member?.personId;
    if (!personId) return finish("unknown_user");
    await this.subs.syncStatuses(personId);
    const cfg = await this.settings.all();
    const holidays = new Set((await this.prisma.studioHoliday.findMany({ select: { date: true } })).map((h) => isoDate(h.date)));

    const out: { ev?: ScanEvent } = {};
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${personId}))`;
      const person = await tx.person.findUniqueOrThrow({ where: { id: personId }, include: { staff: true } });
      const isStaff = !!person.staff;

      // Repeat scans inside the cooldown, and scans that arrive after a newer one was handled, are ignored.
      const cooldownMs = (cfg.scan_cooldown_seconds as number) * 1000;
      const accepted = { in: ["checked_in", "checked_out", "autoclosed_checked_in"] };
      const prev = await tx.rawScanEvent.findFirst({ where: { deviceUserId: raw.deviceUserId, id: { not: raw.id }, processResult: accepted }, orderBy: { scannedAt: "desc" } });
      if (prev && prev.scannedAt > raw.scannedAt) return "ignored_out_of_order";
      if (prev && raw.scannedAt.getTime() - prev.scannedAt.getTime() < cooldownMs) return "ignored_cooldown";

      const maxMs = (cfg.max_session_minutes as number) * 60_000;
      const open = await tx.attendanceSession.findFirst({ where: { personId, status: "open" } });
      let autoclosed = false;
      if (open) {
        if (raw.scannedAt.getTime() - open.checkInAt.getTime() > maxMs) {
          await tx.attendanceSession.update({ where: { id: open.id }, data: { status: "closed", checkOutAt: new Date(open.checkInAt.getTime() + maxMs), closeSource: "system_autoclose" } });
          autoclosed = true;
        } else if (raw.scannedAt <= open.checkInAt) {
          return "ignored_out_of_order";
        } else {
          await tx.attendanceSession.update({ where: { id: open.id }, data: { status: "closed", checkOutAt: raw.scannedAt, closeSource: "scan" } });
          out.ev = { type: "check_out", sessionId: open.id, personId, name: person.fullName, isStaff, notice: null, at: raw.scannedAt };
          return "checked_out";
        }
      }

      // Check-in
      const day = todayIst(raw.scannedAt);
      const flags: string[] = [];
      let notice: "no_membership" | "suspended" | null = null;
      if (!isStaff) {
        const hours = (cfg.opening_hours as Record<string, { open: string; close: string; breakFrom?: string; breakTo?: string } | null>)[istParts(raw.scannedAt).weekday];
        const m = istParts(raw.scannedAt).minutes;
        const onBreak = !!hours?.breakFrom && !!hours?.breakTo && m >= toMin(hours.breakFrom) && m < toMin(hours.breakTo);
        if (!hours || m < toMin(hours.open) || m > toMin(hours.close) || onBreak) flags.push("off_hours");
        if (holidays.has(isoDate(day))) flags.push("holiday");
        if (person.status === "suspended") { flags.push("suspended"); notice = "suspended"; }
        else if (person.status === "archived") { flags.push("archived"); notice = "suspended"; }
        else if (!(await this.hasMembership(tx, personId, day))) { flags.push("no_membership"); notice = "no_membership"; }
      }
      const s = await tx.attendanceSession.create({
        data: { personId, checkInAt: raw.scannedAt, source: "scan", day, flags, rawScanEventId: raw.id },
      });
      await this.recalcDay(tx, personId, day);
      out.ev = { type: "check_in", sessionId: s.id, personId, name: person.fullName, isStaff, notice, at: raw.scannedAt };
      return autoclosed ? "autoclosed_checked_in" : "checked_in";
    });
    await finish(result);
    if (out.ev) this.events.scans.next(out.ev);
    // Credit or reverse XP and coins now that the visit is saved. A failure here never undoes the check-in.
    if (out.ev && !out.ev.isStaff) await this.rewards.afterAttendance(out.ev.personId);
    return result;
  }

  /** An active (or since-expired) membership covering the day. Exhausted and pending ones don't count. */
  private async hasMembership(tx: Tx, personId: string, day: Date) {
    return (await tx.subscription.count({
      where: { personId, status: { in: ["active", "expired"] }, startDate: { lte: day }, OR: [{ endDate: null }, { endDate: { gte: day } }] },
    })) > 0;
  }

  /**
   * Single place that makes a day's derived data consistent after any scan or correction:
   * the first live session is the first of the day, and session-based memberships that deduct on visit
   * have exactly one scan deduction that day (none if there is no eligible first visit).
   * Phase 6 hooks XP, coins and streaks in here too.
   */
  async recalcDay(tx: Tx, personId: string, day: Date) {
    const sessions = await tx.attendanceSession.findMany({ where: { personId, day, status: { not: "voided" } }, orderBy: { checkInAt: "asc" } });
    const person = await tx.person.findUniqueOrThrow({ where: { id: personId }, include: { staff: true } });
    for (const [i, s] of sessions.entries()) {
      let eligible = i === 0 && !person.staff;
      if (eligible) {
        eligible = s.source === "scan"
          ? !s.flags.some((f) => BLOCKING_FLAGS.includes(f))
          : person.status === "active" && (await this.hasMembership(tx, personId, day));
      }
      if (s.isFirstOfDay !== (i === 0) || s.rewardEligible !== eligible) await tx.attendanceSession.update({ where: { id: s.id }, data: { isFirstOfDay: i === 0, rewardEligible: eligible } });
    }
    const first = sessions[0];
    const eligible = !!first && !person.staff && (first.source === "scan" ? !first.flags.some((f) => BLOCKING_FLAGS.includes(f)) : person.status === "active" && (await this.hasMembership(tx, personId, day)));

    const candidates = await tx.subscription.findMany({
      where: { personId, consumesSessionOnVisit: true, sessionsTotal: { not: null }, status: { in: ["active", "exhausted"] }, startDate: { lte: day }, OR: [{ endDate: null }, { endDate: { gte: day } }] },
    });
    for (const sub of candidates) {
      const uses = await tx.sessionUse.findMany({ where: { subscriptionId: sub.id, usedOn: day } });
      const live = uses.find((u) => !u.voidedAt);
      const staffVoided = uses.some((u) => u.voidedAt && u.source === "scan" && u.voidedReason !== AUTO_VOID);
      if (live?.source === "scan") {
        if (!eligible) await tx.sessionUse.update({ where: { id: live.id }, data: { voidedAt: new Date(), voidedReason: AUTO_VOID } });
        else if (live.attendanceSessionId !== first!.id) await tx.sessionUse.update({ where: { id: live.id }, data: { attendanceSessionId: first!.id } });
      } else if (!live && eligible && !staffVoided) {
        const used = await this.subs.sessionsUsed(tx, sub.id);
        if (used < sub.sessionsTotal!) await tx.sessionUse.create({ data: { subscriptionId: sub.id, usedOn: day, source: "scan", attendanceSessionId: first!.id } });
      }
      await this.subs.refreshSessionState(tx, sub.id);
    }
  }

  /** Closes open sessions that ran past the maximum length (forgotten check-outs). Run on a timer. */
  async autocloseStale() {
    const max = (await this.settings.get("max_session_minutes")) as number;
    const stale = await this.prisma.attendanceSession.findMany({ where: { status: "open", checkInAt: { lt: new Date(Date.now() - max * 60_000) } } });
    for (const s of stale)
      await this.prisma.attendanceSession.updateMany({ where: { id: s.id, status: "open" }, data: { status: "closed", closeSource: "system_autoclose", checkOutAt: new Date(s.checkInAt.getTime() + max * 60_000) } });
    return stale.length;
  }

  // ---------- reading ----------

  private personSel = { select: { id: true, fullName: true, phone: true, member: { select: { memberCode: true } }, staff: { select: { role: true } } } } as const;

  async live() {
    await this.autocloseStale();
    const rows = await this.prisma.attendanceSession.findMany({ where: { status: "open" }, include: { person: this.personSel }, orderBy: { checkInAt: "desc" } });
    return { members: rows.filter((r) => !r.person.staff), staff: rows.filter((r) => r.person.staff) };
  }

  sessions(q: { date?: string; kind?: string; personId?: string }) {
    const day = q.date ? new Date(q.date + "T00:00:00Z") : todayIst();
    return this.prisma.attendanceSession.findMany({
      where: { ...(q.personId ? { personId: q.personId } : { day }), ...(q.kind === "staff" ? { person: { staff: { isNot: null } } } : q.kind === "member" ? { person: { staff: null } } : {}) },
      include: { person: this.personSel }, orderBy: { checkInAt: "desc" }, take: 300,
    });
  }

  flagged() {
    return this.prisma.attendanceSession.findMany({
      where: { status: { not: "voided" }, reviewedAt: null, NOT: { flags: { isEmpty: true } } },
      include: { person: this.personSel }, orderBy: { checkInAt: "desc" }, take: 200,
    });
  }

  feed(limit = 30) {
    return this.prisma.rawScanEvent.findMany({ orderBy: { scannedAt: "desc" }, take: Math.min(limit, 100), select: { id: true, deviceUserId: true, scannedAt: true, verifyType: true, processResult: true } });
  }

  // ---------- review and corrections (admin) ----------

  private async session(id: string) {
    const s = await this.prisma.attendanceSession.findUnique({ where: { id }, include: { person: this.personSel } });
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Session not found" });
    return s;
  }

  async review(id: string, note: string | undefined, actor: Actor, ip?: string) {
    await this.session(id);
    const s = await this.prisma.attendanceSession.update({ where: { id }, data: { reviewedAt: new Date(), reviewedBy: actor.id, reviewNote: note } });
    await this.audit.log({ actorId: actor.id, action: "attendance.review", entityType: "attendance_session", entityId: id, after: { note }, ip });
    return s;
  }

  /** What a void would undo, shown before the admin confirms. Rewards (XP, coins, streak) join this list in Phase 6. */
  async impact(id: string) {
    const s = await this.session(id);
    const uses = await this.prisma.sessionUse.findMany({ where: { attendanceSessionId: id, voidedAt: null }, include: { subscription: { select: { packageName: true } } } });
    return { sessionsReturned: uses.map((u) => ({ useId: u.id, package: u.subscription.packageName, date: isoDate(u.usedOn) })), rewardEligible: s.rewardEligible, isFirstOfDay: s.isFirstOfDay };
  }

  private async assertNoOverlap(tx: Tx, personId: string, start: Date, end: Date | null, exceptId?: string) {
    const others = await tx.attendanceSession.findMany({ where: { personId, status: { not: "voided" }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    const far = new Date("9999-01-01");
    for (const o of others)
      if (start < (o.checkOutAt ?? far) && (end ?? far) > o.checkInAt) throw new ConflictException({ code: "OVERLAP", message: "This overlaps another visit by the same person" });
  }

  async manualCreate(b: z.infer<typeof manualSchema>, actor: Actor, ip?: string) {
    const person = await this.prisma.person.findUnique({ where: { id: b.personId } });
    if (!person) throw new NotFoundException({ code: "NOT_FOUND", message: "Person not found" });
    const start = new Date(b.checkInAt), end = b.checkOutAt ? new Date(b.checkOutAt) : null;
    if (end && end <= start) throw new BadRequestException({ code: "VALIDATION", message: "Check-out must be after check-in" });
    if (start.getTime() > Date.now() + 60_000) throw new BadRequestException({ code: "VALIDATION", message: "Check-in can't be in the future" });
    const day = todayIst(start);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${b.personId}))`;
      if (!end && (await tx.attendanceSession.findFirst({ where: { personId: b.personId, status: "open" } })))
        throw new ConflictException({ code: "ALREADY_INSIDE", message: "This person is already checked in. Check them out first." });
      await this.assertNoOverlap(tx, b.personId, start, end);
      const s = await tx.attendanceSession.create({ data: { personId: b.personId, checkInAt: start, checkOutAt: end, status: end ? "closed" : "open", closeSource: end ? "manual" : null, source: "manual", day, createdBy: actor.id } });
      await this.recalcDay(tx, b.personId, day);
      return s;
    });
    await this.audit.log({ actorId: actor.id, action: "attendance.manual_create", entityType: "attendance_session", entityId: created.id, after: { personId: b.personId, checkInAt: b.checkInAt, checkOutAt: b.checkOutAt, reason: b.reason }, ip });
    await this.rewards.afterAttendance(b.personId);
    return created;
  }

  async edit(id: string, b: z.infer<typeof editSchema>, actor: Actor, ip?: string) {
    const before = await this.session(id);
    if (before.status === "voided") throw new BadRequestException({ code: "VOIDED", message: "This session was voided" });
    const start = b.checkInAt ? new Date(b.checkInAt) : before.checkInAt;
    const end = b.checkOutAt ? new Date(b.checkOutAt) : before.checkOutAt;
    if (end && end <= start) throw new BadRequestException({ code: "VALIDATION", message: "Check-out must be after check-in" });
    if (todayIst(start).getTime() !== before.day.getTime()) throw new BadRequestException({ code: "DAY_CHANGE", message: "Check-in must stay on the same day. Void this visit and add a new one instead." });
    const after = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${before.personId}))`;
      await this.assertNoOverlap(tx, before.personId, start, end, id);
      const s = await tx.attendanceSession.update({ where: { id }, data: { checkInAt: start, checkOutAt: end, ...(end && before.status === "open" ? { status: "closed", closeSource: "manual" } : {}) } });
      await this.recalcDay(tx, before.personId, before.day);
      return s;
    });
    await this.audit.log({ actorId: actor.id, action: "attendance.edit", entityType: "attendance_session", entityId: id, before: { checkInAt: before.checkInAt, checkOutAt: before.checkOutAt, status: before.status }, after: { checkInAt: after.checkInAt, checkOutAt: after.checkOutAt, status: after.status, reason: b.reason }, ip });
    await this.rewards.afterAttendance(before.personId);
    return after;
  }

  async voidSession(id: string, reason: string, actor: Actor, ip?: string) {
    const before = await this.session(id);
    if (before.status === "voided") throw new BadRequestException({ code: "VOIDED", message: "Already voided" });
    const impact = await this.impact(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${before.personId}))`;
      await tx.attendanceSession.update({ where: { id }, data: { status: "voided" } });
      await this.recalcDay(tx, before.personId, before.day);
    });
    await this.audit.log({ actorId: actor.id, action: "attendance.void", entityType: "attendance_session", entityId: id, before: { status: before.status, checkInAt: before.checkInAt }, after: { reason, reversed: impact }, ip });
    await this.rewards.afterAttendance(before.personId);
    // A voided visit that was still open must leave the live gym and entrance screen too.
    if (before.status === "open") {
      const p = await this.prisma.person.findUnique({ where: { id: before.personId }, select: { fullName: true, staff: { select: { personId: true } } } });
      if (p) this.events.scans.next({ type: "check_out", sessionId: id, personId: before.personId, name: p.fullName, isStaff: !!p.staff, notice: null, at: new Date() });
    }
    return { id, status: "voided", ...impact };
  }

  // ---------- manual session deduction (trainer or admin) ----------

  async useSession(subscriptionId: string, actor: Actor, ip?: string) {
    const today = todayIst();
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM subscription WHERE id = ${subscriptionId}::uuid FOR UPDATE`;
      const sub = await tx.subscription.findUnique({ where: { id: subscriptionId } });
      if (!sub) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
      if (actor.role === "TRAINER" && sub.trainerId !== actor.id) throw new ForbiddenException({ code: "NOT_YOUR_CLIENT", message: "Only the assigned trainer or an admin can deduct a session" });
      if (sub.sessionsTotal == null) throw new BadRequestException({ code: "NOT_SESSION_BASED", message: "This membership isn't session-based" });
      if (sub.status !== "active") throw new BadRequestException({ code: "NOT_ACTIVE", message: `A ${sub.status} membership can't be used` });
      if (sub.endDate && sub.endDate < today) throw new BadRequestException({ code: "EXPIRED", message: "This membership has expired" });
      if ((await this.subs.sessionsUsed(tx, sub.id)) >= sub.sessionsTotal) throw new BadRequestException({ code: "NO_SESSIONS", message: "No sessions left" });
      if (await tx.sessionUse.findFirst({ where: { subscriptionId, usedOn: today, voidedAt: null } }))
        throw new ConflictException({ code: "ALREADY_USED_TODAY", message: "A session was already deducted today, by a scan or by staff" });
      const use = await tx.sessionUse.create({ data: { subscriptionId, usedOn: today, source: "manual", staffId: actor.id } });
      await tx.subscriptionEvent.create({ data: { subscriptionId, action: "session_used_manual", staffId: actor.id, afterJson: { usedOn: isoDate(today) } } });
      await this.subs.refreshSessionState(tx, subscriptionId, actor.id);
      return use;
    });
    await this.audit.log({ actorId: actor.id, action: "session.use_manual", entityType: "subscription", entityId: subscriptionId, ip });
    return out;
  }

  /** Admin gives a session back (wrong deduction). */
  async voidUse(useId: string, reason: string, actor: Actor, ip?: string) {
    const u = await this.prisma.sessionUse.findUnique({ where: { id: useId } });
    if (!u) throw new NotFoundException({ code: "NOT_FOUND", message: "Not found" });
    if (u.voidedAt) throw new BadRequestException({ code: "VOIDED", message: "Already given back" });
    await this.prisma.$transaction(async (tx) => {
      await tx.sessionUse.update({ where: { id: useId }, data: { voidedAt: new Date(), voidedReason: reason } });
      await tx.subscriptionEvent.create({ data: { subscriptionId: u.subscriptionId, action: "session_given_back", reason, staffId: actor.id } });
      await this.subs.refreshSessionState(tx, u.subscriptionId, actor.id);
    });
    await this.audit.log({ actorId: actor.id, action: "session.void_use", entityType: "session_use", entityId: useId, after: { reason }, ip });
    return { id: useId, voided: true };
  }
}
