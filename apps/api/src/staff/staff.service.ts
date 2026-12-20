import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { defaultPassword, normalizePhone } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { AuthService } from "../auth/auth.service";
import { addDays, isoDate, todayIst } from "../common/billing";
import { AttendanceService } from "../attendance/attendance.service";
import { PeopleService } from "../people/people.service";
import { PrismaService } from "../prisma/prisma.service";

const phone = z.string().transform(normalizePhone).refine((p) => /^\d{10}$/.test(p), "Enter a 10-digit phone number");
const role = z.enum(["admin", "trainer"]);
export const staffCreate = z.object({
  fullName: z.string().trim().min(2).max(100), phone,
  email: z.string().trim().toLowerCase().email().max(120),
  role, deviceUserId: z.string().trim().min(1).max(20).optional().or(z.literal("").transform(() => undefined)),
});
export const staffEdit = z.object({
  fullName: z.string().trim().min(2).max(100).optional(), phone: phone.optional(),
  email: z.string().trim().toLowerCase().email().max(120).optional(),
  role: role.optional(), deviceUserId: z.string().trim().min(1).max(20).nullable().optional(),
});
export const staffActive = z.object({ active: z.boolean(), reason: z.string().trim().min(3).max(300).optional() });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const attendanceQuery = z.object({ from: day.optional(), to: day.optional(), personId: z.string().uuid().optional() });

@Injectable()
export class StaffService {
  constructor(private prisma: PrismaService, private audit: AuditService, private auth: AuthService, private people: PeopleService, private attendanceSvc: AttendanceService) {}

  async list() {
    const rows = await this.prisma.person.findMany({
      where: { kind: "staff", staff: { isNot: null } }, orderBy: { fullName: "asc" },
      include: { staff: true, credential: { select: { lastLoginAt: true, mustChangePassword: true } }, trainerSubs: { where: { status: { in: ["active", "paused", "scheduled"] } }, select: { personId: true } } },
    });
    return rows.map((p) => ({
      id: p.id, fullName: p.fullName, phone: p.phone, email: p.email, role: p.staff!.role, active: p.staff!.active,
      deviceUserId: p.staff!.deviceUserId, lastLoginAt: p.credential?.lastLoginAt ?? null, mustChangePassword: p.credential?.mustChangePassword ?? false,
      clients: new Set(p.trainerSubs.map((s) => s.personId)).size,
    }));
  }

  private async staffOrThrow(id: string) {
    const p = await this.prisma.person.findUnique({ where: { id }, include: { staff: true } });
    if (!p || p.kind !== "staff" || !p.staff) throw new NotFoundException({ code: "NOT_FOUND", message: "Staff member not found" });
    return p;
  }

  /** The studio must always keep one active admin who can log in. */
  private async guardLastAdmin(id: string) {
    const others = await this.prisma.staff.count({ where: { role: "admin", active: true, personId: { not: id }, person: { status: "active" } } });
    if (others === 0) throw new BadRequestException({ code: "LAST_ADMIN", message: "There must be at least one active admin. Make someone else an admin first." });
  }

  async create(input: z.infer<typeof staffCreate>, actorId: string, ip?: string) {
    const c = await this.people.conflicts({ phone: input.phone, email: input.email, deviceUserId: input.deviceUserId });
    if (c.length) throw new ConflictException({ code: "DUPLICATE", message: c.map((x) => `${x.field} already belongs to ${x.fullName}`).join("; "), conflicts: c });
    const password = defaultPassword(input.phone);
    const p = await this.prisma.person.create({
      data: {
        kind: "staff", fullName: input.fullName, phone: input.phone, email: input.email,
        staff: { create: { role: input.role, deviceUserId: input.deviceUserId ?? null } },
        credential: { create: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } },
      },
    });
    if (input.deviceUserId) await this.attendanceSvc.backfillUnknown(input.deviceUserId).catch(() => 0);
    await this.audit.log({ actorId, action: "staff.create", entityType: "person", entityId: p.id, after: { role: input.role, deviceUserId: input.deviceUserId ?? null }, ip });
    return { id: p.id, fullName: p.fullName, role: input.role, defaultPassword: password };
  }

  async edit(id: string, patch: z.infer<typeof staffEdit>, actor: { id: string }, ip?: string) {
    const before = await this.staffOrThrow(id);
    if (patch.role && patch.role !== before.staff!.role) {
      if (id === actor.id) throw new BadRequestException({ code: "SELF", message: "You can't change your own role" });
      if (before.staff!.role === "admin") await this.guardLastAdmin(id);
    }
    const c = await this.people.conflicts({ phone: patch.phone, email: patch.email, deviceUserId: patch.deviceUserId ?? undefined }, id);
    if (c.length) throw new ConflictException({ code: "DUPLICATE", message: c.map((x) => `${x.field} already belongs to ${x.fullName}`).join("; "), conflicts: c });
    const { role: r, deviceUserId, ...rest } = patch;
    await this.prisma.person.update({ where: { id }, data: { ...rest, staff: { update: { ...(r ? { role: r } : {}), ...(deviceUserId !== undefined ? { deviceUserId } : {}) } } } });
    // A role change must take effect at once, so existing logins end.
    if (r && r !== before.staff!.role) await this.auth.revokeAll(id);
    const after = await this.staffOrThrow(id);
    if (deviceUserId && deviceUserId !== before.staff!.deviceUserId) await this.attendanceSvc.backfillUnknown(deviceUserId).catch(() => 0);
    await this.audit.log({
      actorId: actor.id, action: "staff.edit", entityType: "person", entityId: id,
      before: { fullName: before.fullName, phone: before.phone, email: before.email, role: before.staff!.role, deviceUserId: before.staff!.deviceUserId },
      after: { fullName: after.fullName, phone: after.phone, email: after.email, role: after.staff!.role, deviceUserId: after.staff!.deviceUserId }, ip,
    });
    return { id };
  }

  async setActive(id: string, active: boolean, reason: string | undefined, actor: { id: string }, ip?: string) {
    const p = await this.staffOrThrow(id);
    if (p.staff!.active === active) throw new BadRequestException({ code: "NO_CHANGE", message: active ? "Already active" : "Already deactivated" });
    if (!active) {
      if (id === actor.id) throw new BadRequestException({ code: "SELF", message: "You can't deactivate yourself" });
      if (p.staff!.role === "admin") await this.guardLastAdmin(id);
      if (!reason) throw new BadRequestException({ code: "VALIDATION", message: "Give a reason" });
    }
    await this.prisma.staff.update({ where: { personId: id }, data: { active } });
    if (!active) await this.auth.revokeAll(id);
    await this.audit.log({ actorId: actor.id, action: active ? "staff.reactivate" : "staff.deactivate", entityType: "person", entityId: id, after: { reason: reason ?? null }, ip });
    return { id, active };
  }

  async resetPassword(id: string, actorId: string, ip?: string) {
    const p = await this.staffOrThrow(id);
    const password = defaultPassword(p.phone);
    await this.prisma.credential.update({ where: { personId: id }, data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true } });
    await this.auth.revokeAll(id);
    await this.audit.log({ actorId, action: "staff.reset_password", entityType: "person", entityId: id, ip });
    return { defaultPassword: password };
  }

  /** Staff attendance tab: every staff visit from the device, plus a per-person summary. Defaults to the last 30 days. */
  async attendance(q: z.infer<typeof attendanceQuery>) {
    const to = q.to ? new Date(q.to + "T00:00:00Z") : todayIst();
    const from = q.from ? new Date(q.from + "T00:00:00Z") : addDays(to, -29);
    if (from > to) throw new BadRequestException({ code: "VALIDATION", message: "'from' is after 'to'" });
    const sessions = await this.prisma.attendanceSession.findMany({
      where: { day: { gte: from, lte: to }, status: { not: "voided" }, person: { staff: { isNot: null } }, ...(q.personId ? { personId: q.personId } : {}) },
      include: { person: { select: { fullName: true, staff: { select: { role: true } } } } },
      orderBy: { checkInAt: "desc" }, take: 2000,
    });
    const rows = sessions.map((s) => ({
      id: s.id, personId: s.personId, name: s.person.fullName, role: s.person.staff?.role ?? null, day: isoDate(s.day),
      checkInAt: s.checkInAt, checkOutAt: s.checkOutAt, closeSource: s.closeSource,
      minutes: s.checkOutAt ? Math.round((s.checkOutAt.getTime() - s.checkInAt.getTime()) / 60_000) : null, flags: s.flags,
    }));
    const by = new Map<string, { personId: string; name: string; role: string | null; days: Set<string>; minutes: number; visits: number; autoClosed: number }>();
    for (const r of rows) {
      const e = by.get(r.personId) ?? { personId: r.personId, name: r.name, role: r.role, days: new Set<string>(), minutes: 0, visits: 0, autoClosed: 0 };
      e.days.add(r.day); e.visits++; e.minutes += r.minutes ?? 0; if (r.closeSource === "system_autoclose") e.autoClosed++;
      by.set(r.personId, e);
    }
    const summary = [...by.values()].map((e) => ({ personId: e.personId, name: e.name, role: e.role, daysPresent: e.days.size, visits: e.visits, totalMinutes: e.minutes, autoClosed: e.autoClosed }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { from: isoDate(from), to: isoDate(to), summary, rows };
  }
}
