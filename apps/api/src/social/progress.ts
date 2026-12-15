import { addDays, isoDate, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";

/** Midnight at the start of an IST calendar day (given as yyyy-mm-dd), as a real instant. */
export const istStart = (day: string) => new Date(`${day}T00:00:00+05:30`);
const monday = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7));

export type Period = "week" | "month";
/** First and last IST day (inclusive) of the current week (Mon to Sun) or calendar month. */
export function periodRange(period: Period, today = todayIst()): { from: Date; to: Date } {
  if (period === "week") { const from = monday(today); return { from, to: addDays(from, 6) }; }
  const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  return { from, to: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)) };
}

/** Ledger keys that count as "earned by training"; manual adjustments, purchases and challenge prizes do not count towards XP rankings. */
export const EARNED_KEY = /^(visit|week|vm|sm):/;

/** Visits that earned rewards (first scan of a day with an active membership) between two IST days, inclusive. */
export async function visitsBetween(prisma: PrismaService, personIds: string[], from: Date, to: Date) {
  const rows = await prisma.attendanceSession.findMany({
    where: { personId: { in: personIds }, status: { not: "voided" }, isFirstOfDay: true, rewardEligible: true, day: { gte: from, lte: to } },
    select: { personId: true, day: true },
  });
  const days = new Map<string, Set<string>>();
  for (const r of rows) { const s = days.get(r.personId) ?? new Set(); s.add(isoDate(r.day)); days.set(r.personId, s); }
  return new Map([...days].map(([k, v]) => [k, v.size]));
}

/** XP earned from training between two IST days, inclusive (reversed visits net out). */
export async function xpBetween(prisma: PrismaService, personIds: string[], from: Date, to: Date) {
  const rows = await prisma.rewardLedger.findMany({
    where: { personId: { in: personIds }, kind: "xp", createdAt: { gte: istStart(isoDate(from)), lt: istStart(isoDate(addDays(to, 1))) } },
    select: { personId: true, key: true, amount: true },
  });
  const out = new Map<string, number>();
  for (const r of rows) if (EARNED_KEY.test(r.key)) out.set(r.personId, (out.get(r.personId) ?? 0) + r.amount);
  return out;
}

/** Members who currently have a running membership: the only ones who earn rewards and appear in rankings. */
export async function withActiveMembership(prisma: PrismaService, personIds: string[]): Promise<Set<string>> {
  if (!personIds.length) return new Set();
  const today = todayIst();
  const rows = await prisma.subscription.findMany({
    where: { personId: { in: personIds }, status: "active", OR: [{ endDate: null }, { endDate: { gte: today } }] },
    select: { personId: true }, distinct: ["personId"],
  });
  return new Set(rows.map((r) => r.personId));
}

/** Ranks with ties sharing a place (1, 2, 2, 4). Input must already be sorted best first. */
export function withRanks<T extends { value: number }>(sorted: T[]): (T & { rank: number })[] {
  const out: (T & { rank: number })[] = [];
  sorted.forEach((e, i) => out.push({ ...e, rank: i > 0 && sorted[i - 1].value === e.value ? out[i - 1].rank : i + 1 }));
  return out;
}
