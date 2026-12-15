// Imports members, memberships and payments from the old gym software's "all details report".
//
//   pnpm --filter @zivon/api db:import-legacy -- --file "C:\path\all_details_report.xls"            (dry run, changes nothing)
//   pnpm --filter @zivon/api db:import-legacy -- --file "C:\path\all_details_report.xls" --apply    (writes; back up the database first)
//
// Options: --report-dir <dir>  (default ./import-reports, git-ignored)   --keep-exact-duplicates
// Safe to run again: members are matched by member code and phone, memberships by a fingerprint of the old row, so nothing doubles.
// Names, phones and emails are never printed. The reports hold register IDs and row numbers only.
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultPassword } from "@zivon/shared";
import { PrismaClient } from "../../src/generated/prisma/client";
import { memberCode } from "../../src/common/billing";
import { parseReport } from "./parse";
import { buildPlan, type Issue, type PlannedMember } from "./plan";

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? undefined : process.argv[i + 1]; };
const flag = (n: string) => process.argv.includes(`--${n}`);
const rupees = (p: number) => `Rs ${(p / 100).toLocaleString("en-IN")}`;
const D = (s: string) => new Date(`${s}T00:00:00Z`);

async function main() {
  const file = arg("file");
  if (!file) throw new Error('Give the report with --file "path\\to\\all_details_report.xls"');
  const apply = flag("apply");
  const reportDir = arg("report-dir") ?? "import-reports";
  const { rows, headerProblems } = parseReport(readFileSync(file, "utf8"));
  if (headerProblems.length) throw new Error(headerProblems.join("; "));
  const plan = buildPlan(rows, { keepExactDuplicates: flag("keep-exact-duplicates") });
  const issues: Issue[] = [...plan.issues];
  const stats: Record<string, number> = { ...plan.stats };

  const prisma = process.env.DATABASE_URL ? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) }) : null;
  if (!prisma && apply) throw new Error("DATABASE_URL is not set");
  const created = { members: 0, memberships: 0, payments: 0, packages: 0, existingMembers: 0, alreadyImported: 0 };
  try {
    let admin: { id: string } | null = null; let gstBp = 1800;
    const pkgIds = new Map<string, string>();
    if (prisma) {
      admin = await prisma.person.findFirst({ where: { kind: "staff", status: "active", staff: { role: "admin", active: true } }, select: { id: true }, orderBy: { createdAt: "asc" } });
      if (!admin) throw new Error("No active admin found in the database. Run db:seed first.");
      const g = await prisma.studioSetting.findUnique({ where: { key: "gst_rate_default_bp" } });
      if (typeof g?.valueJson === "number") gstBp = g.valueJson;
      for (const p of await prisma.package.findMany({ where: { name: { in: plan.packages.map((p) => p.name) } }, select: { id: true, name: true } })) pkgIds.set(p.name, p.id);
    } else console.log("DATABASE_URL not set: checking the file only (no database conflict checks).");

    if (apply && prisma && admin) {
      for (const p of plan.packages) if (!pkgIds.has(p.name)) {
        const row = await prisma.package.create({ data: { name: p.name, category: p.category, pricePaise: p.pricePaise, durationDays: p.durationDays, sessionCount: p.sessionCount, status: "active", benefits: "Imported from the previous software. Check price and duration." } });
        pkgIds.set(p.name, row.id); created.packages++;
      }
    }
    const hash = new Map<string, string>();
    let i = 0, maxNumber = 0;
    for (const m of plan.members) {
      if (++i % 250 === 0) console.log(`  ...${i}/${plan.members.length} members checked`);
      const code = memberCode(m.number); maxNumber = Math.max(maxNumber, m.number);
      const state = prisma ? await resolve(prisma, m, code) : ({ kind: "new" } as const);
      if (state.kind === "conflict") { for (const r of rowsOf(m)) issues.push({ sr: r, registerId: m.registerId, reason: state.reason, detail: state.detail }); continue; }
      if (state.kind === "existing") created.existingMembers++;
      let personId = state.kind === "existing" ? state.personId : "";
      const fresh = m.subs.length ? await freshSubs(prisma, m) : [];
      created.alreadyImported += m.subs.length - fresh.length;
      if (!apply || !prisma || !admin) { if (state.kind === "new") created.members++; created.memberships += fresh.length; created.payments += fresh.filter((s) => s.paidPaise > 0).length; continue; }

      const pw = defaultPassword(m.phone);
      if (state.kind === "new" && !hash.has(pw)) hash.set(pw, await bcrypt.hash(pw, 10));
      await prisma.$transaction(async (tx) => {
        if (state.kind === "new") {
          const person = await tx.person.create({
            data: {
              kind: "member", fullName: m.fullName, phone: m.phone, email: m.email, dob: m.dob ? D(m.dob) : null, gender: m.gender,
              member: { create: { memberCode: code, deviceUserId: m.deviceUserId } },
              credential: { create: { passwordHash: hash.get(pw)!, mustChangePassword: true } },
            },
          });
          personId = person.id; created.members++;
        }
        for (const s of fresh) {
          const sub = await tx.subscription.create({
            data: {
              personId, packageId: pkgIds.get(s.packageName)!, status: s.end < today() ? "expired" : s.start > today() ? "scheduled" : "active",
              startDate: D(s.start), endDate: D(s.end), sessionsTotal: s.sessions, packageName: s.packageName,
              durationDays: Math.round((D(s.end).getTime() - D(s.start).getTime()) / 86400000) + 1, consumesSessionOnVisit: false, gstRateBp: gstBp,
              priceOriginalPaise: s.priceOriginalPaise, discountType: s.discounted ? "price" : null, discountValue: s.discounted ? s.priceFinalPaise : null,
              priceFinalPaise: s.priceFinalPaise, isComplimentary: s.complimentary, createdBy: admin!.id,
            },
          });
          await tx.subscriptionEvent.create({ data: { subscriptionId: sub.id, action: "legacy_import", reason: s.key, staffId: admin!.id, afterJson: { oldRow: s.sr } } });
          created.memberships++;
          if (s.paidPaise > 0) {
            await tx.payment.create({ data: { subscriptionId: sub.id, amountPaise: s.paidPaise, method: s.method, reference: `Imported (${s.paidBy || "old software"})`, receivedAt: new Date(`${s.receivedOn}T12:00:00+05:30`), recordedBy: admin!.id } });
            created.payments++;
          }
        }
      }, { timeout: 60_000, maxWait: 30_000 });
    }
    if (apply && prisma && admin) {
      const cur = await prisma.counter.findUnique({ where: { key: "member" } });
      if (!cur || cur.last < maxNumber) await prisma.counter.upsert({ where: { key: "member" }, create: { key: "member", last: maxNumber }, update: { last: maxNumber } });
      await prisma.auditLog.create({ data: { actorId: admin.id, action: "import.legacy", entityType: "import", afterJson: { ...created, skippedRows: issues.length } } });
    }

    mkdirSync(reportDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const csv = ["sr_no,register_id,reason,detail", ...issues.map((x) => [x.sr, x.registerId, x.reason, JSON.stringify(x.detail ?? "")].join(","))].join("\n");
    writeFileSync(join(reportDir, `skipped-${stamp}.csv`), csv);
    writeFileSync(join(reportDir, `summary-${stamp}.json`), JSON.stringify({ mode: apply ? "apply" : "dry-run", stats, created, notes: plan.notes, skippedByReason: tally(issues) }, null, 2));

    console.log(`\n${apply ? "IMPORT DONE" : "DRY RUN (nothing written)"}`);
    console.log(`Rows in file: ${stats.rowsInFile}   Members: ${plan.members.length}   Memberships: ${stats.membershipsPlanned}   Payments: ${stats.paymentsPlanned}   Total received: ${rupees(stats.totalReceivedPaise)}`);
    console.log(`${apply ? "Created" : "Would create"}: ${created.members} new members, ${created.memberships} memberships, ${created.payments} payments${apply ? `, ${created.packages} packages` : ""}`);
    console.log(`Already in the database: ${created.existingMembers} members, ${created.alreadyImported} memberships (left as they are)`);
    console.log(`Skipped rows: ${issues.length}`, tally(issues));
    console.log(`Merged duplicate registrations: ${plan.notes.merged.length}   Placeholder phones: ${plan.notes.placeholderPhones.length}   Dates repaired: ${plan.notes.datesDerived.length}   Emails left blank (shared/invalid): ${plan.notes.emailsBlanked.length + plan.notes.invalidEmailsDropped.length}   Device IDs dropped (shared): ${plan.notes.deviceIdsDropped.length}`);
    console.log(`Reports written to ${reportDir}`);
  } finally { await prisma?.$disconnect(); }
}

const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const tally = (xs: Issue[]) => xs.reduce<Record<string, number>>((a, x) => ((a[x.reason] = (a[x.reason] ?? 0) + 1), a), {});
const rowsOf = (m: PlannedMember) => (m.subs.length ? m.subs.map((s) => s.sr) : ["-"]);

type Db = PrismaClient;
type Resolved = { kind: "new" } | { kind: "existing"; personId: string } | { kind: "conflict"; reason: Issue["reason"]; detail: string };
/** Who already owns this member code / phone / email / device id? */
async function resolve(prisma: Db, m: PlannedMember, code: string): Promise<Resolved> {
  const byCode = await prisma.member.findUnique({ where: { memberCode: code }, select: { personId: true, person: { select: { phone: true } } } });
  if (byCode) return byCode.person.phone === m.phone ? { kind: "existing", personId: byCode.personId } : { kind: "conflict", reason: "code_taken_by_other_person", detail: `${code} already belongs to someone with a different phone` };
  const byPhone = await prisma.person.findUnique({ where: { phone: m.phone }, select: { id: true, member: { select: { memberCode: true } } } });
  if (byPhone) return { kind: "conflict", reason: "phone_taken_by_other_person", detail: `phone already used by ${byPhone.member?.memberCode ?? "staff"}` };
  if (m.email && (await prisma.person.findUnique({ where: { email: m.email }, select: { id: true } }))) m.email = null;
  if (m.deviceUserId && (await prisma.member.findUnique({ where: { deviceUserId: m.deviceUserId }, select: { personId: true } }))) m.deviceUserId = null;
  return { kind: "new" };
}
async function freshSubs(prisma: Db | null, m: PlannedMember) {
  if (!prisma) return m.subs;
  const done = new Set((await prisma.subscriptionEvent.findMany({ where: { action: "legacy_import", reason: { in: m.subs.map((s) => s.key) } }, select: { reason: true } })).map((e) => e.reason));
  return m.subs.filter((s) => !done.has(s.key));
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
