// Pure planning step: turns parsed legacy rows into members, memberships and payments, and lists every row it will not import.
// No database access here, so it is safe to dry-run anywhere and easy to test.
import { createHash } from "node:crypto";
import type { LegacyRow } from "./parse";

export type SkipReason =
  | "no_member_id" | "bad_phone" | "bad_name" | "bad_dates" | "exact_duplicate_row"
  | "phone_belongs_to_other_member" | "member_skipped" | "already_imported" | "code_taken_by_other_person" | "phone_taken_by_other_person";

export type PlannedSub = {
  key: string; sr: string; packageName: string; start: string; end: string; priceOriginalPaise: number; priceFinalPaise: number;
  discounted: boolean; complimentary: boolean; paidPaise: number; method: "cash" | "upi" | "card" | "bank" | "other"; paidBy: string;
  receivedOn: string; sessions: number | null;
};
export type PlannedMember = {
  registerId: string; number: number; mergedRegisterIds: string[]; fullName: string; phone: string; email: string | null;
  dob: string | null; gender: string | null; deviceUserId: string | null; subs: PlannedSub[];
};
export type PlannedPackage = { name: string; category: string; durationDays: number | null; sessionCount: number | null; pricePaise: number };
export type Issue = { sr: string; registerId: string; reason: SkipReason; detail?: string };
export type Plan = {
  members: PlannedMember[]; packages: PlannedPackage[]; issues: Issue[];
  notes: { emailsBlanked: string[]; placeholderPhones: string[]; datesDerived: string[]; deviceIdsDropped: string[]; invalidEmailsDropped: string[]; merged: string[] };
  stats: Record<string, number>;
};

export const PLAUSIBLE_FROM = "2019-01-01";
export const normPhone = (raw: string) => { const d = raw.replace(/\D/g, ""); return d.length === 12 && d.startsWith("91") ? d.slice(2) : d; };
const isoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? s : null;
const paise = (s: string): number | null => { const n = Number(s.replace(/,/g, "")); return s.trim() !== "" && Number.isFinite(n) ? Math.round(n * 100) : null; };
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
const titleCase = (s: string) => s.replace(/\s+/g, " ").trim().split(" ").map((w) => (w === w.toUpperCase() || w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w)).join(" ");

export function methodOf(paidBy: string): PlannedSub["method"] {
  const p = paidBy.toLowerCase();
  if (p === "cash") return "cash";
  if (/googlepay|gpay|phonepe|phonepay|paytm|bhim|upi/.test(p)) return "upi";
  if (/card/.test(p)) return "card";
  if (/bank|neft|imps|rtgs|cheque|check/.test(p)) return "bank";
  return "other";
}
export const categoryOf = (n: string) => (/\bPT\b|personal/i.test(n) ? "pt" : /group|yoga|dance|zumba|kids|kick/i.test(n) ? "group" : "gym");
export const sessionsOf = (n: string): number | null => { const m = n.match(/(\d+)\s*sessions?\b/i); return m && /\bPT\b/i.test(n) ? Number(m[1]) : null; };
/** Fallback length for a package with no clean rows at all: "3 MONTHS" in the name = 91 days. */
export const monthsInName = (n: string): number | null => { const m = n.match(/(\d+)\s*(?:months?|m)\b/i); return m && Number(m[1]) > 0 && Number(m[1]) <= 24 ? Math.round(Number(m[1]) * 30.4) : null; };
/** Old names that are the same package typed two ways. Merged into one package on import. */
export const PACKAGE_ALIASES: Record<string, string> = { "2 MONTHS": "2MONTHS", "Combo 6+6": "Combo GYM Package 6m + 6m", "3 MONTHS GYM": "3 months", "PT 3 MONTHS 24000": "PT STAFF 3 MONTHS" };
export const legacyPackageName = (n: string) => { const c = n.replace(/\s+/g, " ").trim().slice(0, 100); return PACKAGE_ALIASES[c] ?? c; };

export function buildPlan(rows: LegacyRow[], opts: { keepExactDuplicates?: boolean; today?: string } = {}): Plan {
  const issues: Issue[] = [];
  const notes: Plan["notes"] = { placeholderPhones: [], datesDerived: [], emailsBlanked: [], deviceIdsDropped: [], invalidEmailsDropped: [], merged: [] };
  const seen = new Map<string, number>();
  const byReg = new Map<string, { rows: LegacyRow[] }>();

  for (const r of rows) {
    const reg = r.registerId.trim().toUpperCase();
    if (!/^MBR\d+$/.test(reg)) { issues.push({ sr: r.sr, registerId: reg, reason: "no_member_id" }); continue; }
    const fp = [reg, r.packageName, r.joining, r.expire, r.received, r.receiptDate, r.paidBy, r.packageAmount].join("|");
    const n = (seen.get(fp) ?? 0) + 1; seen.set(fp, n);
    if (n > 1 && !opts.keepExactDuplicates) { issues.push({ sr: r.sr, registerId: reg, reason: "exact_duplicate_row" }); continue; }
    (r as LegacyRow & { _key?: string })._key = createHash("sha1").update(fp + "#" + n).digest("hex").slice(0, 20);
    if (!byReg.has(reg)) byReg.set(reg, { rows: [] });
    byReg.get(reg)!.rows.push(r);
  }

  // One person per register ID. Same phone + same name + same birthday under two IDs = the same person registered twice: merged into the lower ID.
  type P = { reg: string; num: number; r0: LegacyRow; rows: LegacyRow[]; merged: string[] };
  const people: P[] = [...byReg.entries()].map(([reg, v]) => ({ reg, num: Number(reg.slice(3)), r0: v.rows[0], rows: v.rows, merged: [] })).sort((a, b) => a.num - b.num);
  const phoneOwner = new Map<string, P>();
  const kept: P[] = [];
  for (const p of people) {
    const phone = normPhone(p.r0.mobile);
    if (!/^\d{10}$/.test(phone)) { for (const r of p.rows) issues.push({ sr: r.sr, registerId: p.reg, reason: "bad_phone" }); continue; }
    if (p.r0.name.trim().length < 2) { for (const r of p.rows) issues.push({ sr: r.sr, registerId: p.reg, reason: "bad_name" }); continue; }
    const owner = phoneOwner.get(phone);
    if (owner) {
      const same = owner.r0.name.trim().toLowerCase() === p.r0.name.trim().toLowerCase() && owner.r0.birthday === p.r0.birthday;
      if (same) { owner.rows.push(...p.rows); owner.merged.push(p.reg); notes.merged.push(`${p.reg} -> ${owner.reg}`); continue; }
      // Different person on the same phone: the app needs one phone per person, so this member gets a clearly fake placeholder
      // (0000 + register number) to be corrected in the app later. Login is ZIVON + the last 4 digits of that placeholder.
      p.r0 = { ...p.r0, mobile: "0000" + String(p.num).padStart(6, "0") };
      notes.placeholderPhones.push(`${p.reg} (shares a phone with ${owner.reg})`);
      phoneOwner.set(p.r0.mobile, p); kept.push(p);
      continue;
    }
    phoneOwner.set(phone, p); kept.push(p);
  }

  const emailOwner = new Map<string, string>(); const devOwner = new Map<string, string>();
  // Typical length of each old package, from rows whose dates look right. Used to repair rows with a bad start or end date.
  const typical = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const a = isoDate(r.joining), b = isoDate(r.expire);
    if (a && b && a >= PLAUSIBLE_FROM && b >= a && b <= "2035-12-31") { const m = typical.get(legacyPackageName(r.packageName)) ?? new Map(); const d = days(a, b); m.set(d, (m.get(d) ?? 0) + 1); typical.set(legacyPackageName(r.packageName), m); }
  }
  const typicalDays = (name: string) => { const m = typical.get(name); return m ? [...m.entries()].sort((x, y) => y[1] - x[1])[0][0] : null; };
  const addD = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
  const today = opts.today ?? new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const members: PlannedMember[] = [];
  const pkgAgg = new Map<string, { days: Map<number, number>; sessions: number | null; amounts: Map<number, number>; category: string }>();
  let discounted = 0, complimentary = 0, noPackageAmount = 0;

  for (const p of kept) {
    const emailRaw = (p.rows.map((r) => r.email).find((e) => e) ?? "").toLowerCase();
    let email: string | null = null;
    if (emailRaw) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailRaw) || emailRaw.length > 120) notes.invalidEmailsDropped.push(p.reg);
      else if (emailOwner.has(emailRaw)) notes.emailsBlanked.push(`${p.reg} (shared with ${emailOwner.get(emailRaw)})`);
      else { emailOwner.set(emailRaw, p.reg); email = emailRaw; }
    }
    const devRaw = (p.rows.map((r) => r.machineId).find((e) => e) ?? "").trim();
    let deviceUserId: string | null = null;
    if (devRaw) { if (devOwner.has(devRaw)) notes.deviceIdsDropped.push(`${p.reg} (shared with ${devOwner.get(devRaw)})`); else { devOwner.set(devRaw, p.reg); deviceUserId = devRaw; } }

    const subs: PlannedSub[] = [];
    for (const r of p.rows) {
      let start = isoDate(r.joining), end = isoDate(r.expire);
      const okDate = (d: string | null) => !!d && d >= PLAUSIBLE_FROM && d <= "2035-12-31";
      if (!okDate(start) || !okDate(end) || end! < start!) {
        // Repair: trust whichever date sits closest to the receipt date, derive the other from the package's usual length.
        const dur = typicalDays(legacyPackageName(r.packageName)) ?? monthsInName(r.packageName); const rec = isoDate(r.receiptDate); const recOk = okDate(rec) ? rec : null;
        const near = (d: string) => (recOk ? Math.abs(Date.parse(d) - Date.parse(recOk)) : 0);
        if (dur) {
          const fromStart = okDate(start) ? start : null, fromEnd = okDate(end) ? addD(end!, -(dur - 1)) : null;
          const pick = fromStart && fromEnd ? (near(fromStart) <= near(fromEnd) ? fromStart : fromEnd) : fromStart ?? fromEnd ?? recOk;
          if (pick) { start = pick; end = addD(pick, dur - 1); notes.datesDerived.push(`${p.reg} row ${r.sr}`); }
        }
      }
      if (!start || !end || !okDate(start) || !okDate(end) || end < start) { issues.push({ sr: r.sr, registerId: p.reg, reason: "bad_dates", detail: `${r.joining} to ${r.expire}` }); continue; }
      const received = paise(r.received) ?? 0, listed = paise(r.packageAmount);
      if (listed === null) noPackageAmount++;
      const final = received > 0 ? received : (listed ?? 0);
      const original = listed !== null && listed > final ? listed : final;
      const disc = original > final; if (disc) discounted++;
      const comp = final === 0; if (comp) complimentary++;
      const dur = days(start, end);
      const name = legacyPackageName(r.packageName);
      const a = pkgAgg.get(name) ?? { days: new Map(), sessions: sessionsOf(r.packageName), amounts: new Map(), category: categoryOf(r.packageName) };
      a.days.set(dur, (a.days.get(dur) ?? 0) + 1); a.amounts.set(original, (a.amounts.get(original) ?? 0) + 1); pkgAgg.set(name, a);
      subs.push({
        key: `legacy:${(r as LegacyRow & { _key?: string })._key}`, sr: r.sr, packageName: name, start, end, priceOriginalPaise: original, priceFinalPaise: final,
        discounted: disc, complimentary: comp, paidPaise: received, method: methodOf(r.paidBy), paidBy: r.paidBy.slice(0, 40),
        receivedOn: isoDate(r.receiptDate) && r.receiptDate >= PLAUSIBLE_FROM ? r.receiptDate : start, sessions: sessionsOf(r.packageName),
      });
    }
    if (!subs.length && p.rows.length) for (const r of p.rows) { /* all rows already reported */ void r; }
    const bd = isoDate(p.r0.birthday); const dob = bd && bd >= "1920-01-01" && bd <= today ? bd : null;
    members.push({
      registerId: p.reg, number: p.num, mergedRegisterIds: p.merged, fullName: titleCase(p.r0.name).slice(0, 100), phone: normPhone(p.r0.mobile),
      email, dob, gender: /^(male|female)$/i.test(p.r0.gender) ? p.r0.gender[0].toUpperCase() + p.r0.gender.slice(1).toLowerCase() : null,
      deviceUserId, subs: subs.sort((a, b) => a.start.localeCompare(b.start)),
    });
  }

  const mode = <T>(m: Map<T, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const packages: PlannedPackage[] = [...pkgAgg.entries()].map(([name, a]) => ({ name, category: a.category, durationDays: mode(a.days), sessionCount: a.sessions, pricePaise: mode(a.amounts) ?? 0 }));
  const stats = {
    rowsInFile: rows.length, membersPlanned: members.length, membershipsPlanned: members.reduce((s, m) => s + m.subs.length, 0),
    paymentsPlanned: members.reduce((s, m) => s + m.subs.filter((x) => x.paidPaise > 0).length, 0), legacyPackages: packages.length,
    rowsSkipped: issues.length, membersMerged: notes.merged.length, placeholderPhones: notes.placeholderPhones.length, datesDerived: notes.datesDerived.length, emailsBlanked: notes.emailsBlanked.length, deviceIdsDropped: notes.deviceIdsDropped.length,
    invalidEmailsDropped: notes.invalidEmailsDropped.length, discountedRows: discounted, noPackageAmountRows: noPackageAmount, zeroPriceRows: complimentary,
    withoutBirthday: members.filter((m) => !m.dob).length, totalReceivedPaise: members.reduce((s, m) => s + m.subs.reduce((t, x) => t + x.paidPaise, 0), 0),
  };
  return { members, packages, issues, notes, stats };
}
