import { fuzzyScore } from "@zivon/shared";
import { netPaid, todayIst } from "../common/billing";

export interface Findable { id: string; fullName: string; phone: string; email: string | null; memberCode: string | null }
export interface Held {
  status: string; startDate: Date; endDate: Date | null; priceFinalPaise: number; writtenOffPaise: number;
  payments: { status: string; amountPaise: number; refunds: { amountPaise: number }[] }[];
}

/** How well the typed text matches this person: name (typos allowed), phone, member ID or email. 0 = not at all. */
export function matchScore(term: string, p: Findable): number {
  const t = term.toLowerCase();
  const digits = term.replace(/\D/g, "");
  let best = fuzzyScore(term, p.fullName);
  if (p.memberCode) {
    const code = p.memberCode.toLowerCase();
    if (code === t) best = 100;
    else if (t.length >= 3 && code.includes(t)) best = Math.max(best, 80);
    // "12" or "0012" finds member number 12.
    else if (digits && digits === t && Number(code.replace(/.*\D/, "")) === Number(digits)) best = Math.max(best, 95);
  }
  if (digits.length >= 3 && /^[\d\s+()-]+$/.test(term)) {
    if (p.phone.includes(digits)) best = Math.max(best, p.phone.startsWith(digits) || p.phone.endsWith(digits) ? 90 : 75);
    else if (digits.length === 10 && [...digits].filter((d, i) => d !== p.phone[i]).length === 1) best = Math.max(best, 45); // one digit wrong
  }
  if (p.email && t.length >= 3 && p.email.toLowerCase().includes(t)) best = Math.max(best, 65);
  return best;
}

const DAY = 86400_000;
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/**
 * How likely the front desk is here to sell to or collect from this person, with the reason shown next to the name:
 * money due, a plan ending or just ended, an active member, or a new joiner with no plan yet.
 */
export function likelihood(subs: Held[], personStatus: string, joinedAt: Date, today = todayIst()): { boost: number; note: string | null } {
  const real = subs.filter((s) => s.status !== "cancelled");
  const due = real.reduce((sum, s) => sum + Math.max(0, s.priceFinalPaise - s.writtenOffPaise - netPaid(s.payments)), 0);
  const running = real.filter((s) => s.status !== "exhausted" && (!s.endDate || s.endDate >= today));
  const lastEnd = Math.max(0, ...real.filter((s) => s.endDate && s.endDate < today).map((s) => s.endDate!.getTime()));
  let boost = 0;
  let note: string | null = null;
  if (running.length) {
    // The latest end across running and already-renewed plans; open-ended (session) plans never "end soon".
    const until = running.some((s) => !s.endDate) ? null : Math.max(...running.map((s) => s.endDate!.getTime()));
    const left = until === null ? null : Math.round((until - today.getTime()) / DAY);
    if (left !== null && left <= 14) { boost = 26; note = left === 0 ? "Ends today" : `Ends in ${days(left)}`; }
    else { boost = 16; note = "Active"; }
  } else if (lastEnd) {
    const ago = Math.round((today.getTime() - lastEnd) / DAY);
    boost = ago <= 30 ? 24 : ago <= 90 ? 18 : ago <= 365 ? 8 : 2;
    note = ago <= 90 ? `Ended ${days(ago)} ago` : "Expired";
  } else if (!real.length) {
    const fresh = today.getTime() - joinedAt.getTime() <= 30 * DAY;
    boost = fresh ? 22 : 6;
    note = fresh ? "New, no plan yet" : "No plan";
  } else { boost = 18; note = "Sessions used up"; }
  if (due > 0) { boost += 12; note = `₹${(due / 100).toLocaleString("en-IN")} due`; }
  if (personStatus !== "active") { boost -= 40; note = personStatus === "suspended" ? "Suspended" : "Archived"; }
  return { boost, note };
}
