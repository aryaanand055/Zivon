import { Injectable, Logger } from "@nestjs/common";
import { levelFromXp, xpForLevel } from "@zivon/shared";
import { Prisma } from "../generated/prisma/client";
import { addDays, isoDate, todayIst } from "../common/billing";
import { AttendanceEvents } from "../attendance/attendance.events";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { DEFAULT_ACHIEVEMENTS, DEFAULT_RULES, Rule, RULE_CODES, RuleCode, Step } from "./rewards.rules";

const AUTO = /^(visit|week|vm|sm):/;
const monday = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7));
type Tx = Prisma.TransactionClient;

export interface StreakInfo { current: number; longest: number; weekVisits: number; target: number; freezesLeft: number; holidaysThisWeek: number }

/** Pure: streak numbers from rewarded visit days. Week = Monday to Sunday; a week is met when visits plus freezes reach the target. */
export function computeStreaks(days: string[], holidays: Set<string>, today: Date, target: number, freezes: number) {
  const visitWeeks = new Map<string, number>();
  for (const d of days) { const m = isoDate(monday(new Date(d + "T00:00:00Z"))); visitWeeks.set(m, (visitWeeks.get(m) ?? 0) + 1); }
  const thisWeek = monday(today);
  const metWeeks: string[] = [];        // completed weeks that were met
  const outcome = new Map<string, boolean>();
  if (days.length) {
    const first = [...visitWeeks.keys()].sort()[0];
    for (let w = new Date(first + "T00:00:00Z"); w < thisWeek; w = addDays(w, 7)) {
      const v = visitWeeks.get(isoDate(w)) ?? 0;
      const ok = v > 0 && target - v <= freezes;
      outcome.set(isoDate(w), ok);
      if (ok) metWeeks.push(isoDate(w));
    }
  }
  const weekVisits = visitWeeks.get(isoDate(thisWeek)) ?? 0;
  const currentMet = weekVisits >= target;
  let longest = 0, run = 0, runEndsAtLast = 0;
  const order = [...outcome.keys()].sort();
  for (const w of order) { run = outcome.get(w) ? run + 1 : 0; longest = Math.max(longest, run); }
  runEndsAtLast = run;
  let current = runEndsAtLast + (currentMet ? 1 : 0);
  if (currentMet) longest = Math.max(longest, runEndsAtLast + 1);
  longest = Math.max(longest, current);
  let holidaysThisWeek = 0;
  for (let i = 0; i < 7; i++) if (holidays.has(isoDate(addDays(thisWeek, i)))) holidaysThisWeek++;
  return { metWeeks, current, longest, weekVisits, holidaysThisWeek, freezesLeft: Math.max(0, freezes - Math.min(freezes, holidaysThisWeek)) };
}

@Injectable()
export class RewardsService {
  private log = new Logger("Rewards");
  constructor(private prisma: PrismaService, private notes: NotificationsService, private events: AttendanceEvents) {}

  async rules(): Promise<Record<RuleCode, Rule>> {
    const rows = await this.prisma.rewardRule.findMany();
    const out = { ...DEFAULT_RULES } as Record<RuleCode, Rule>;
    for (const r of rows) if ((RULE_CODES as string[]).includes(r.code)) out[r.code as RuleCode] = { ...DEFAULT_RULES[r.code as RuleCode], xp: r.xp, coins: r.coins, config: r.configJson ?? DEFAULT_RULES[r.code as RuleCode].config };
    return out;
  }

  async ensureAchievements() {
    if (await this.prisma.achievement.count()) return;
    await this.prisma.achievement.createMany({ data: DEFAULT_ACHIEVEMENTS, skipDuplicates: true });
  }

  /** Works out everything a member should have earned from attendance, and writes the difference to the ledger.
   * Safe to run any time and as often as needed: a visit that was corrected away is reversed, a restored one is credited again. */
  async reconcile(personId: string, opts: { announce?: boolean } = {}) {
    await this.ensureAchievements();
    const rules = await this.rules();
    const today = todayIst();
    const [sessions, holidayRows] = await Promise.all([
      this.prisma.attendanceSession.findMany({ where: { personId, status: { not: "voided" }, isFirstOfDay: true, rewardEligible: true }, select: { day: true } }),
      this.prisma.studioHoliday.findMany({ select: { date: true } }),
    ]);
    const days = [...new Set(sessions.map((s) => isoDate(s.day)))].sort();
    const holidays = new Set(holidayRows.map((h) => isoDate(h.date)));
    const cfg = rules.weekly_streak.config as { targetDays: number; freezes: number };
    const st = computeStreaks(days, holidays, today, cfg.targetDays, cfg.freezes);

    // What each automatic key should be worth right now (value null = not earned).
    const want = new Map<string, { xp: number; coins: number }>();
    for (const d of days) want.set(`visit:${d}`, { xp: rules.visit.xp, coins: rules.visit.coins });
    for (const w of st.metWeeks) want.set(`week:${w}`, { xp: rules.weekly_streak.xp, coins: rules.weekly_streak.coins });
    for (const s of (rules.visit_milestone.config.steps as Step[])) if (days.length >= s.at) want.set(`vm:${s.at}`, { xp: s.xp, coins: s.coins });
    for (const s of (rules.streak_milestone.config.steps as Step[])) if (st.longest >= s.at) want.set(`sm:${s.at}`, { xp: s.xp, coins: s.coins });

    const credited: string[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"rewards:" + personId}))`;
      const rows = await tx.rewardLedger.findMany({ where: { personId, key: { not: "" } }, orderBy: { createdAt: "asc" } });
      const per = new Map<string, { net: number; base: number | null }>();
      for (const r of rows) {
        if (!AUTO.test(r.key)) continue;
        const k = `${r.kind}|${r.key}`;
        const e = per.get(k) ?? { net: 0, base: null };
        e.net += r.amount;
        if (e.base === null && r.amount > 0) e.base = r.amount;
        per.set(k, e);
      }
      const keys = new Set<string>([...want.keys(), ...[...per.keys()].map((k) => k.split("|")[1])]);
      const writes: Prisma.RewardLedgerCreateManyInput[] = [];
      for (const key of keys) {
        for (const kind of ["xp", "coin"] as const) {
          const e = per.get(`${kind}|${key}`) ?? { net: 0, base: null };
          const w = want.get(key);
          const rule = w ? (kind === "xp" ? w.xp : w.coins) : 0;
          // An amount that was already credited keeps its value even if the rule changed since.
          const expected = w ? (e.base ?? rule) : 0;
          const delta = expected - e.net;
          if (delta === 0) continue;
          const code = delta < 0 ? "reversal" : e.base !== null ? "restore" : "award";
          writes.push({ personId, kind, amount: delta, key, reasonCode: code });
          if (code === "award" && /^(vm|sm):/.test(key) && !credited.includes(key)) credited.push(key);
        }
      }
      if (writes.length) await tx.rewardLedger.createMany({ data: writes });
      const sums = await tx.rewardLedger.groupBy({ by: ["kind"], where: { personId }, _sum: { amount: true } });
      const xp = sums.find((s) => s.kind === "xp")?._sum.amount ?? 0;
      const coins = sums.find((s) => s.kind === "coin")?._sum.amount ?? 0;
      const prevLevel = (await tx.memberStats.findUnique({ where: { personId } }))?.level ?? 1;
      const stats = await tx.memberStats.upsert({
        where: { personId },
        create: { personId, xpTotal: xp, level: levelFromXp(xp), coinBalance: coins, currentStreakWeeks: st.current, longestStreakWeeks: st.longest, visitTotal: days.length },
        update: { xpTotal: xp, level: levelFromXp(xp), coinBalance: coins, currentStreakWeeks: st.current, longestStreakWeeks: st.longest, visitTotal: days.length },
      });
      const newly = await this.checkAchievements(tx, personId, stats);
      return { stats, newly, levelUp: stats.level > prevLevel ? stats.level : null };
    });

    if (opts.announce !== false) {
      for (const a of result.newly) await this.notes.notify({ personId, type: "achievement", link: "/member/achievements", dedupeKey: `ach:${personId}:${a.id}`, title: `Achievement: ${a.name}`, body: a.description });
      if (result.levelUp) await this.notes.notify({ personId, type: "achievement", link: "/member/rewards", dedupeKey: `level:${personId}:${result.levelUp}`, title: `You reached level ${result.levelUp}` });
      for (const key of credited) await this.celebrate(personId, key);
    }
    return { stats: result.stats, credited, achievements: result.newly.map((a) => a.code) };
  }

  private async checkAchievements(tx: Tx, personId: string, stats: { visitTotal: number; longestStreakWeeks: number; level: number }) {
    const [all, have] = await Promise.all([tx.achievement.findMany({ where: { active: true } }), tx.memberAchievement.findMany({ where: { personId } })]);
    const got = new Set(have.map((h) => h.achievementId));
    const newly = all.filter((a) => !got.has(a.id) && (a.ruleType === "visits" ? stats.visitTotal : a.ruleType === "streak_weeks" ? stats.longestStreakWeeks : stats.level) >= a.threshold);
    if (newly.length) await tx.memberAchievement.createMany({ data: newly.map((a) => ({ personId, achievementId: a.id })) });
    return newly;
  }

  /** A big milestone made at the door: the entrance screen celebrates. */
  private async celebrate(personId: string, key: string) {
    const open = await this.prisma.attendanceSession.findFirst({ where: { personId, status: "open" }, orderBy: { checkInAt: "desc" }, select: { id: true } });
    if (open) this.events.milestones.next({ sessionId: open.id, personId, kind: key });
  }

  /** Best-effort wrapper for attendance code: rewards must never break a check-in. */
  async afterAttendance(personId: string) {
    try { await this.reconcile(personId); } catch (e) { this.log.error(`reconcile failed for ${personId}: ${(e as Error).message}`); }
  }

  /** Weekly rollover and catch-up: members with recent attendance or a running streak. */
  async reconcileRecent() {
    const since = addDays(todayIst(), -21);
    const recent = await this.prisma.attendanceSession.findMany({ where: { day: { gte: since }, status: { not: "voided" } }, select: { personId: true }, distinct: ["personId"] });
    const streaking = await this.prisma.memberStats.findMany({ where: { currentStreakWeeks: { gt: 0 } }, select: { personId: true } });
    const ids = new Set([...recent.map((r) => r.personId), ...streaking.map((s) => s.personId)]);
    for (const id of ids) await this.afterAttendance(id);
    return ids.size;
  }

  // ---- what a member sees ----
  async summary(personId: string) {
    const [stats0, rules, holidayRows] = await Promise.all([this.prisma.memberStats.findUnique({ where: { personId } }), this.rules(), this.prisma.studioHoliday.findMany({ select: { date: true } })]);
    const stats = stats0 ?? (await this.reconcile(personId, { announce: false })).stats;
    const cfg = rules.weekly_streak.config as { targetDays: number; freezes: number };
    const sessions = await this.prisma.attendanceSession.findMany({ where: { personId, status: { not: "voided" }, isFirstOfDay: true, rewardEligible: true }, select: { day: true } });
    const days = [...new Set(sessions.map((s) => isoDate(s.day)))];
    const st = computeStreaks(days, new Set(holidayRows.map((h) => isoDate(h.date))), todayIst(), cfg.targetDays, cfg.freezes);
    const ledger = await this.prisma.rewardLedger.findMany({ where: { personId }, orderBy: { createdAt: "desc" }, take: 30 });
    const floor = xpForLevel(stats.level), next = xpForLevel(stats.level + 1);
    return {
      xp: stats.xpTotal, level: stats.level, xpIntoLevel: stats.xpTotal - floor, xpForNextLevel: next - floor, coins: stats.coinBalance,
      visitTotal: stats.visitTotal,
      streak: { current: stats.currentStreakWeeks, longest: stats.longestStreakWeeks, weekVisits: st.weekVisits, target: cfg.targetDays, freezesLeft: st.freezesLeft, freezesPerWeek: cfg.freezes },
      recent: ledger.map((l) => ({ id: l.id, kind: l.kind, amount: l.amount, reason: describeKey(l.key, l.reasonCode, l.note), at: l.createdAt })),
    };
  }

  async achievements(personId: string) {
    await this.ensureAchievements();
    const [all, have, stats] = await Promise.all([
      this.prisma.achievement.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
      this.prisma.memberAchievement.findMany({ where: { personId } }),
      this.prisma.memberStats.findUnique({ where: { personId } }),
    ]);
    const at = new Map(have.map((h) => [h.achievementId, h.achievedAt]));
    const now = (type: string) => (type === "visits" ? stats?.visitTotal : type === "streak_weeks" ? stats?.longestStreakWeeks : stats?.level) ?? 0;
    return all.map((a) => ({ id: a.id, code: a.code, name: a.name, description: a.description, threshold: a.threshold, ruleType: a.ruleType, earnedAt: at.get(a.id) ?? null, progress: Math.min(a.threshold, now(a.ruleType)) }));
  }
}

export function describeKey(key: string, code: string, note?: string | null): string {
  const [kind, rest] = [key.split(":")[0], key.split(":").slice(1).join(":")];
  const base = kind === "visit" ? `Visit on ${rest}` : kind === "week" ? `Weekly streak, week of ${rest}` : kind === "vm" ? `${rest} visits reached` : kind === "sm" ? `${rest}-week streak reached`
    : kind === "challenge" ? "Challenge reward" : kind === "purchase" ? "Store purchase" : kind === "manual" ? (note || "Adjusted by the studio") : key;
  return code === "reversal" ? `Reversed: ${base}` : code === "restore" ? `Restored: ${base}` : base;
}
