import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { defaultPassword, normalizePhone, Role } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { AttendanceService } from "../attendance/attendance.service";
import { AuthService } from "../auth/auth.service";
import { ageOn, memberCode, netPaid, todayIst } from "../common/billing";
import { nextCounter } from "../common/counter";
import { likelihood, matchScore } from "./rank";
import { PrismaService } from "../prisma/prisma.service";

const phone = z.string().transform(normalizePhone).refine((p) => /^\d{10}$/.test(p), "Enter a 10-digit phone number");
const email = z.string().trim().toLowerCase().email().max(120);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !isNaN(Date.parse(d)), "Invalid date");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone,
  email: email.optional().or(z.literal("").transform(() => undefined)),
  dob: date.refine((d) => new Date(d) <= new Date(), "Date of birth can't be in the future"),
  gender: z.string().max(20).optional(),
  emergencyContact: z.string().max(100).optional(),
  guardianName: z.string().trim().max(100).optional(),
  guardianContact: z.string().trim().max(50).optional(),
  biometricConsent: z.literal(true, { message: "Biometric consent is required" }),
  guardianConsent: z.boolean().optional(),
  deviceUserId: z.string().trim().min(1).max(20).optional().or(z.literal("").transform(() => undefined)),
}).superRefine((v, ctx) => {
  if (ageOn(new Date(v.dob)) < 18) {
    if (!v.guardianName || !v.guardianContact) ctx.addIssue({ code: "custom", path: ["guardianName"], message: "Guardian name and contact are required under 18" });
    if (v.guardianConsent !== true) ctx.addIssue({ code: "custom", path: ["guardianConsent"], message: "Guardian consent is required under 18" });
  }
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const editSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: phone.optional(),
  email: email.nullable().optional(),
  dob: date.optional(),
  gender: z.string().max(20).nullable().optional(),
  emergencyContact: z.string().max(100).nullable().optional(),
  guardianName: z.string().max(100).nullable().optional(),
  guardianContact: z.string().max(50).nullable().optional(),
  deviceUserId: z.string().trim().min(1).max(20).nullable().optional(),
});
export const ownContactSchema = z.object({ phone: phone.optional(), email: email.nullable().optional() });
export const statusSchema = z.object({ status: z.enum(["active", "suspended", "archived"]), reason: z.string().trim().min(3).max(300) });

@Injectable()
export class PeopleService {
  constructor(private prisma: PrismaService, private audit: AuditService, private auth: AuthService, private attendance: AttendanceService) {}

  /** Existing people that clash with the given identifiers (phone, email, device user id). */
  async conflicts(q: { phone?: string; email?: string; deviceUserId?: string }, exceptId?: string) {
    const out: { field: string; personId: string; fullName: string; status: string; memberCode: string | null }[] = [];
    const sel = { id: true, fullName: true, status: true, member: { select: { memberCode: true } } } as const;
    const ne = exceptId ? { id: { not: exceptId } } : {};
    if (q.phone) {
      const p = await this.prisma.person.findFirst({ where: { phone: normalizePhone(q.phone), ...ne }, select: sel });
      if (p) out.push({ field: "phone", personId: p.id, fullName: p.fullName, status: p.status, memberCode: p.member?.memberCode ?? null });
    }
    if (q.email) {
      const p = await this.prisma.person.findFirst({ where: { email: q.email.toLowerCase(), ...ne }, select: sel });
      if (p) out.push({ field: "email", personId: p.id, fullName: p.fullName, status: p.status, memberCode: p.member?.memberCode ?? null });
    }
    if (q.deviceUserId) {
      const m = await this.prisma.member.findFirst({ where: { deviceUserId: q.deviceUserId, ...(exceptId ? { personId: { not: exceptId } } : {}) }, select: { person: { select: sel } } });
      const s = await this.prisma.staff.findFirst({ where: { deviceUserId: q.deviceUserId, ...(exceptId ? { personId: { not: exceptId } } : {}) }, select: { person: { select: sel } } });
      const p = m?.person ?? s?.person;
      if (p) out.push({ field: "deviceUserId", personId: p.id, fullName: p.fullName, status: p.status, memberCode: p.member?.memberCode ?? null });
    }
    return out;
  }

  private throwConflicts(c: Awaited<ReturnType<PeopleService["conflicts"]>>): never {
    const archived = c.find((x) => x.status === "archived");
    throw new ConflictException({
      code: archived ? "ARCHIVED_EXISTS" : "DUPLICATE",
      message: archived
        ? `${archived.fullName} (${archived.memberCode ?? "staff"}) is archived. Restore that account instead of registering again.`
        : c.map((x) => `${x.field} already belongs to ${x.fullName}${x.memberCode ? ` (${x.memberCode})` : ""}`).join("; "),
      conflicts: c,
    });
  }

  async register(input: RegisterInput, actorId: string, ip?: string) {
    const c = await this.conflicts({ phone: input.phone, email: input.email, deviceUserId: input.deviceUserId });
    if (c.length) this.throwConflicts(c);
    const password = defaultPassword(input.phone);
    const hash = await bcrypt.hash(password, 10);
    try {
      const person = await this.prisma.$transaction(async (tx) => {
        const code = memberCode(await nextCounter(tx, "member"));
        return tx.person.create({
          data: {
            kind: "member", fullName: input.fullName, phone: input.phone, email: input.email ?? null, dob: new Date(input.dob),
            gender: input.gender, emergencyContact: input.emergencyContact,
            member: {
              create: {
                memberCode: code, deviceUserId: input.deviceUserId ?? null, guardianName: input.guardianName, guardianContact: input.guardianContact,
                biometricConsentAt: new Date(), biometricConsentBy: actorId,
              },
            },
            credential: { create: { passwordHash: hash, mustChangePassword: true } },
          },
          include: { member: true },
        });
      });
      if (input.deviceUserId) await this.attendance.backfillUnknown(input.deviceUserId).catch(() => 0);
      if (person.email)
        await this.prisma.emailOutbox.create({ data: { to: person.email, template: "welcome", payloadJson: { name: person.fullName, memberCode: person.member!.memberCode, phone: input.phone, email: person.email, dob: input.dob, gender: input.gender, emergencyContact: input.emergencyContact, guardianName: input.guardianName ?? null, guardianContact: input.guardianContact ?? null } } }).catch(() => undefined);
      await this.audit.log({ actorId, action: "member.register", entityType: "person", entityId: person.id, after: { memberCode: person.member!.memberCode, guardianConsent: input.guardianConsent ?? null }, ip });
      return { id: person.id, memberCode: person.member!.memberCode, fullName: person.fullName, defaultPassword: password };
    } catch (e: any) {
      if (e?.code === "P2002") this.throwConflicts(await this.conflicts({ phone: input.phone, email: input.email, deviceUserId: input.deviceUserId }));
      throw e;
    }
  }

  /**
   * Search for the front desk. Spelling slips still match, and among similar matches the people most likely to be buying
   * or paying come first (see rank.ts). Trainers get only what they need to find someone and sell.
   */
  async search(q: string | undefined, status: string | undefined, role: Role) {
    const term = q?.trim().slice(0, 80);
    const scope = { kind: "member" as const, ...(status ? { status: status as never } : {}) };
    let match = new Map<string, number>();
    if (term) {
      const all = await this.prisma.person.findMany({ where: scope, select: { id: true, fullName: true, phone: true, email: true, member: { select: { memberCode: true } } } });
      const scored = all.map((p) => [p.id, matchScore(term, { ...p, memberCode: p.member?.memberCode ?? null })] as const).filter(([, score]) => score > 0);
      // Keep everything close enough to the best match that being likely to pay could still lift it into view.
      const top = Math.max(0, ...scored.map(([, score]) => score));
      match = new Map(scored.filter(([, score]) => score >= top - 60).sort((a, b) => b[1] - a[1]).slice(0, 800));
    }
    const rows = await this.prisma.person.findMany({
      where: { ...scope, ...(term ? { id: { in: [...match.keys()] } } : {}) },
      include: { member: true, subscriptions: { include: { package: { select: { code: true, name: true } }, payments: { include: { refunds: true } } } } },
    });
    const out = rows.map((p) => {
      const { boost, note } = likelihood(p.subscriptions, p.status, p.createdAt);
      return {
        score: (match.get(p.id) ?? 0) + boost, note,
        id: p.id, fullName: p.fullName, memberCode: p.member?.memberCode ?? null, phone: p.phone, status: p.status,
        active: [...new Set(p.subscriptions.filter((s) => s.status === "active").map((s) => s.package.code ?? s.package.name))],
        ...(role === "ADMIN" ? { email: p.email, deviceUserId: p.member?.deviceUserId ?? null } : {}),
      };
    });
    const code = (a: { memberCode: string | null }, b: { memberCode: string | null }) => (a.memberCode ?? "").localeCompare(b.memberCode ?? "", undefined, { numeric: true });
    // With nothing typed the list stays as it was: active members first, then by member ID.
    out.sort(term ? (a, b) => b.score - a.score || code(a, b) : (a, b) => (b.active.length > 0 ? 1 : 0) - (a.active.length > 0 ? 1 : 0) || code(a, b));
    return out.slice(0, 100).map(({ score: _score, ...row }) => row);
  }

  /** Full profile for front-desk staff: trainers sell and collect for any member. Measurements stay limited to their own PT clients. */
  async profile(id: string) {
    const p = await this.prisma.person.findUnique({ where: { id }, include: { member: true, credential: { select: { mustChangePassword: true, lastLoginAt: true } } } });
    if (!p || p.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    const subs = await this.prisma.subscription.findMany({ where: { personId: id, status: { notIn: ["cancelled", "expired"] } }, include: { payments: { include: { refunds: true } } } });
    const balanceDuePaise = subs.reduce((s, x) => s + Math.max(0, x.priceFinalPaise - x.writtenOffPaise - netPaid(x.payments)), 0);
    return { ...p, balanceDuePaise };
  }

  async edit(id: string, patch: z.infer<typeof editSchema>, actorId: string, ip?: string) {
    const before = await this.prisma.person.findUnique({ where: { id }, include: { member: true } });
    if (!before || before.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    const c = await this.conflicts({ phone: patch.phone, email: patch.email ?? undefined, deviceUserId: patch.deviceUserId ?? undefined }, id);
    if (c.length) this.throwConflicts(c);
    const { guardianName, guardianContact, deviceUserId, dob, ...rest } = patch;
    await this.prisma.person.update({
      where: { id },
      data: {
        ...rest, ...(dob ? { dob: new Date(dob) } : {}),
        member: { update: { ...(guardianName !== undefined ? { guardianName } : {}), ...(guardianContact !== undefined ? { guardianContact } : {}), ...(deviceUserId !== undefined ? { deviceUserId } : {}) } },
      },
    });
    const after = await this.prisma.person.findUniqueOrThrow({ where: { id }, include: { member: true } });
    if (deviceUserId && deviceUserId !== before.member?.deviceUserId) await this.attendance.backfillUnknown(deviceUserId).catch(() => 0);
    await this.audit.log({ actorId, action: "member.edit", entityType: "person", entityId: id, before: this.pick(before), after: this.pick(after), ip });
    return after;
  }

  private pick(p: any) {
    return { fullName: p.fullName, phone: p.phone, email: p.email, dob: p.dob, gender: p.gender, emergencyContact: p.emergencyContact,
      guardianName: p.member?.guardianName, guardianContact: p.member?.guardianContact, deviceUserId: p.member?.deviceUserId };
  }

  /** Members may change only their own phone and email. Every change is logged. */
  async editOwnContact(id: string, patch: z.infer<typeof ownContactSchema>, ip?: string) {
    const before = await this.prisma.person.findUniqueOrThrow({ where: { id } });
    const c = await this.conflicts({ phone: patch.phone, email: patch.email ?? undefined }, id);
    if (c.length) throw new ConflictException({ code: "DUPLICATE", message: "That phone or email is already used by someone else" });
    const after = await this.prisma.person.update({ where: { id }, data: { phone: patch.phone, email: patch.email } });
    await this.audit.log({ actorId: id, action: "member.contact_change", entityType: "person", entityId: id, before: { phone: before.phone, email: before.email }, after: { phone: after.phone, email: after.email }, ip });
    return { phone: after.phone, email: after.email };
  }

  /** Suspend, archive or reactivate. Suspension and archiving end every session at once. */
  async setStatus(id: string, status: "active" | "suspended" | "archived", reason: string, actorId: string, ip?: string) {
    const p = await this.prisma.person.findUnique({ where: { id } });
    if (!p || p.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    if (p.status === status) throw new BadRequestException({ code: "NO_CHANGE", message: `Already ${status}` });
    await this.prisma.person.update({ where: { id }, data: { status, archivedAt: status === "archived" ? new Date() : null } });
    if (status !== "active") await this.auth.revokeAll(id);
    await this.audit.log({ actorId, action: `member.${status}`, entityType: "person", entityId: id, before: { status: p.status }, after: { status, reason }, ip });
    return { id, status };
  }

  /** Back to ZIVON + last 4 phone digits with a forced change; all sessions end. */
  async resetPassword(id: string, actorId: string, ip?: string) {
    const p = await this.prisma.person.findUnique({ where: { id } });
    if (!p || p.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    const password = defaultPassword(p.phone);
    await this.prisma.credential.update({ where: { personId: id }, data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
    await this.auth.revokeAll(id);
    await this.audit.log({ actorId, action: "member.reset_password", entityType: "person", entityId: id, ip });
    return { defaultPassword: password };
  }

  /** Staff-only list of trainers, for choosing a trainer on a membership. */
  trainers() {
    return this.prisma.person.findMany({ where: { status: "active", staff: { is: { role: "trainer", active: true } } }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } });
  }
}
