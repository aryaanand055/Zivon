import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { AuthService } from "../auth/auth.service";
import { addDays, isoDate, netPaid, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { PaymentsService } from "../payments/payments.service";

export const MEASURE_FIELDS = ["weightKg", "heightCm", "bodyFatPct", "muscleMassKg", "chestCm", "waistCm", "hipCm", "armCm", "thighCm"] as const;
const num = z.number().positive().max(1000);
export const measurementSchema = z.object({
  measuredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  weightKg: num.optional(), heightCm: num.optional(), bodyFatPct: z.number().positive().max(100).optional(), muscleMassKg: num.optional(),
  chestCm: num.optional(), waistCm: num.optional(), hipCm: num.optional(), armCm: num.optional(), thighCm: num.optional(),
}).refine((v) => MEASURE_FIELDS.some((f) => v[f] != null), { message: "Enter at least one measurement" });
export const bodyGoalSchema = z.object({ field: z.enum(MEASURE_FIELDS), target: num });
export const visitGoalSchema = z.object({ target: z.number().int().min(1).max(31) });
export const privacySchema = z.object({
  profilePrivate: z.boolean().optional(), showNameOnScreen: z.boolean().optional(), leaderboardVisible: z.boolean().optional(),
  attendanceVisibleToFriends: z.boolean().optional(), measurementsVisibleToFriends: z.boolean().optional(),
});
export const deletionSchema = z.object({ password: z.string().min(1) });
export const monthSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() });

const monthBounds = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) };
};

@Injectable()
export class MeService {
  constructor(
    private prisma: PrismaService, private audit: AuditService, private settings: SettingsService, private auth: AuthService,
    private subs: SubscriptionsService, private payments: PaymentsService,
  ) {}

  private async visitDays(personId: string, from: Date, to: Date) {
    const rows = await this.prisma.attendanceSession.findMany({
      where: { personId, status: { not: "voided" }, isFirstOfDay: true, day: { gte: from, lt: to } }, select: { day: true }, orderBy: { day: "asc" },
    });
    return rows.map((r) => isoDate(r.day));
  }

  /** The membership a member most needs to see: a running one first, then one waiting for payment or start. */
  private pickCurrent<T extends { status: string }>(subs: T[]): T | null {
    for (const s of ["active", "paused", "scheduled", "pending", "exhausted"]) {
      const f = subs.find((x) => x.status === s);
      if (f) return f;
    }
    return null;
  }

  async memberships(personId: string) {
    await this.subs.syncStatuses(personId);
    const rows = await this.prisma.subscription.findMany({
      where: { personId }, orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      include: { payments: { include: { invoice: true, refunds: true }, orderBy: { receivedAt: "desc" } }, sessionUses: { where: { voidedAt: null }, select: { id: true } }, trainer: { select: { fullName: true } } },
    });
    return rows.map((s) => {
      const paid = netPaid(s.payments);
      const used = s.sessionUses.length;
      return {
        id: s.id, name: s.packageName, status: s.status, startDate: isoDate(s.startDate), endDate: s.endDate ? isoDate(s.endDate) : null,
        daysLeft: s.endDate && ["active", "paused"].includes(s.status) ? Math.max(0, Math.round((s.endDate.getTime() - todayIst().getTime()) / 86400_000)) : null,
        sessionsTotal: s.sessionsTotal, sessionsUsed: s.sessionsTotal != null ? used : null, sessionsLeft: s.sessionsTotal != null ? Math.max(0, s.sessionsTotal - used) : null,
        trainer: s.trainer?.fullName ?? null, pricePaise: s.priceFinalPaise, paidPaise: paid,
        balanceDuePaise: s.status === "cancelled" ? 0 : Math.max(0, s.priceFinalPaise - s.writtenOffPaise - paid), complimentary: s.isComplimentary,
        payments: s.payments.map((p) => ({
          id: p.id, amountPaise: p.amountPaise, method: p.method, receivedAt: p.receivedAt, status: p.status,
          refundedPaise: p.refunds.reduce((t, r) => t + r.amountPaise, 0), invoiceNumber: p.invoice?.invoiceNumber ?? null,
        })),
      };
    });
  }

  async home(personId: string) {
    const today = todayIst();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));
    const [person, days, total, last, goal, subs, notes, anns] = await Promise.all([
      this.prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { member: true } }),
      this.visitDays(personId, monthStart, monthEnd),
      this.prisma.attendanceSession.count({ where: { personId, status: { not: "voided" }, isFirstOfDay: true } }),
      this.prisma.attendanceSession.findFirst({ where: { personId, status: { not: "voided" } }, orderBy: { checkInAt: "desc" } }),
      this.prisma.goal.findUnique({ where: { personId_type: { personId, type: "monthly_visits" } } }),
      this.memberships(personId),
      this.prisma.notification.count({ where: { personId, readAt: null } }),
      this.announcements(3),
    ]);
    return {
      name: person.fullName, memberCode: person.member?.memberCode ?? null,
      month: isoDate(monthStart).slice(0, 7), today: isoDate(today), visitDays: days,
      visitsThisMonth: days.length, totalVisits: total, lastVisitAt: last?.checkInAt ?? null,
      visitGoal: goal?.target ?? null, membership: this.pickCurrent(subs), unreadNotifications: notes, announcements: anns,
    };
  }

  async attendance(personId: string, month?: string) {
    const m = month ?? isoDate(todayIst()).slice(0, 7);
    const { from, to } = monthBounds(m);
    const today = todayIst();
    const weekStart = addDays(today, -((today.getUTCDay() + 6) % 7));
    const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
    const [days, sessions, week, year, goal] = await Promise.all([
      this.visitDays(personId, from, to),
      this.prisma.attendanceSession.findMany({ where: { personId, status: { not: "voided" }, day: { gte: from, lt: to } }, orderBy: { checkInAt: "desc" } }),
      this.visitDays(personId, weekStart, addDays(today, 1)),
      this.visitDays(personId, yearStart, addDays(today, 1)),
      this.prisma.goal.findUnique({ where: { personId_type: { personId, type: "monthly_visits" } } }),
    ]);
    return {
      month: m, visitDays: days, visits: days.length, thisWeek: week.length, thisYear: year.length, visitGoal: goal?.target ?? null,
      sessions: sessions.map((s) => ({
        id: s.id, day: isoDate(s.day), checkInAt: s.checkInAt, checkOutAt: s.checkOutAt,
        minutes: s.checkOutAt ? Math.round((s.checkOutAt.getTime() - s.checkInAt.getTime()) / 60_000) : null,
        autoClosed: s.closeSource === "system_autoclose", open: s.status === "open",
      })),
    };
  }

  async setVisitGoal(personId: string, target: number) {
    await this.prisma.goal.upsert({ where: { personId_type: { personId, type: "monthly_visits" } }, create: { personId, type: "monthly_visits", target }, update: { target } });
    return { target };
  }
  async clearVisitGoal(personId: string) {
    await this.prisma.goal.deleteMany({ where: { personId, type: "monthly_visits" } });
    return { target: null };
  }

  // ---- body measurements (entered by the member, or by their trainer or an admin) ----
  async measurements(personId: string) {
    const [rows, goals] = await Promise.all([
      this.prisma.measurement.findMany({ where: { personId }, orderBy: [{ measuredOn: "asc" }, { createdAt: "asc" }] }),
      this.prisma.goal.findMany({ where: { personId, type: { in: [...MEASURE_FIELDS] } } }),
    ]);
    const bodyGoals: Record<string, number> = {};
    for (const g of goals) bodyGoals[g.type] = g.target;
    return { items: rows.map((r) => ({ ...r, measuredOn: isoDate(r.measuredOn) })), goals: bodyGoals };
  }

  async addMeasurement(personId: string, input: z.infer<typeof measurementSchema>, enteredBy: string, ip?: string) {
    const on = input.measuredOn ? new Date(input.measuredOn + "T00:00:00Z") : todayIst();
    if (on.getTime() > todayIst().getTime()) throw new BadRequestException({ code: "VALIDATION", message: "The date can't be in the future" });
    const { measuredOn: _d, ...fields } = input;
    const row = await this.prisma.measurement.create({ data: { personId, measuredOn: on, enteredBy, ...fields } });
    await this.audit.log({ actorId: enteredBy, action: "measurement.add", entityType: "person", entityId: personId, after: { id: row.id, ...fields }, ip });
    return { ...row, measuredOn: isoDate(row.measuredOn) };
  }

  async deleteMeasurement(personId: string, id: string, actorId: string, ip?: string) {
    const m = await this.prisma.measurement.findFirst({ where: { id, personId } });
    if (!m) throw new NotFoundException({ code: "NOT_FOUND", message: "Measurement not found" });
    if (m.enteredBy !== actorId) throw new ForbiddenException({ code: "FORBIDDEN", message: "You can only delete entries you made yourself" });
    await this.prisma.measurement.delete({ where: { id } });
    await this.audit.log({ actorId, action: "measurement.delete", entityType: "person", entityId: personId, before: m, ip });
    return { id };
  }

  async setBodyGoal(personId: string, field: string, target: number) {
    await this.prisma.goal.upsert({ where: { personId_type: { personId, type: field } }, create: { personId, type: field, target }, update: { target } });
    return this.measurements(personId);
  }
  async clearBodyGoal(personId: string, field: string) {
    if (!(MEASURE_FIELDS as readonly string[]).includes(field)) throw new BadRequestException({ code: "VALIDATION", message: "Unknown measurement" });
    await this.prisma.goal.deleteMany({ where: { personId, type: field } });
    return this.measurements(personId);
  }

  // ---- receipts ----
  private async ownPayment(personId: string, paymentId: string) {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { subscription: { select: { personId: true } }, merchOrder: { select: { personId: true } }, invoice: true } });
    // A voided payment was a mistake at the desk, so it never shows up for the member.
    if (!p || (p.subscription?.personId ?? p.merchOrder?.personId) !== personId || p.status === "voided" || !p.invoice) throw new NotFoundException({ code: "NOT_FOUND", message: "Receipt not found" });
    return p;
  }
  async invoicePdf(personId: string, paymentId: string) {
    await this.ownPayment(personId, paymentId);
    return this.payments.invoicePdf(paymentId, { id: personId, role: "ADMIN" });
  }
  async resendInvoice(personId: string, paymentId: string, ip?: string) {
    await this.ownPayment(personId, paymentId);
    return this.payments.resend(paymentId, { id: personId, role: "ADMIN" }, ip);
  }

  // ---- profile, privacy, deletion ----
  async profile(personId: string) {
    const p = await this.prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { member: true } });
    const m = p.member!;
    return {
      fullName: p.fullName, memberCode: m.memberCode, phone: p.phone, email: p.email, dob: p.dob ? isoDate(p.dob) : null, gender: p.gender,
      emergencyContact: p.emergencyContact, memberSince: p.createdAt,
      privacy: { profilePrivate: m.profilePrivate, showNameOnScreen: m.showNameOnScreen, leaderboardVisible: m.leaderboardVisible, attendanceVisibleToFriends: m.attendanceVisibleToFriends, measurementsVisibleToFriends: m.measurementsVisibleToFriends },
    };
  }

  async setPrivacy(personId: string, patch: z.infer<typeof privacySchema>, ip?: string) {
    const before = (await this.profile(personId)).privacy;
    await this.prisma.member.update({ where: { personId }, data: patch });
    const after = (await this.profile(personId)).privacy;
    await this.audit.log({ actorId: personId, action: "member.privacy_change", entityType: "person", entityId: personId, before, after, ip });
    return after;
  }

  /** Deleting an account only archives it: the member can no longer log in and nothing is erased. */
  async requestDeletion(personId: string, password: string, ip?: string) {
    const cred = await this.prisma.credential.findUniqueOrThrow({ where: { personId } });
    if (!(await bcrypt.compare(password, cred.passwordHash))) throw new ForbiddenException({ code: "WRONG_PASSWORD", message: "That password isn't right" });
    await this.prisma.person.update({ where: { id: personId }, data: { status: "archived", archivedAt: new Date() } });
    await this.auth.revokeAll(personId);
    await this.audit.log({ actorId: personId, action: "member.deletion_requested", entityType: "person", entityId: personId, ip });
    return { archived: true };
  }

  async studio() {
    const c = await this.settings.all();
    return { name: c.studio_name, phone: c.studio_phone, address: c.studio_address, openingHours: c.opening_hours };
  }

  async announcements(take = 20) {
    const now = new Date();
    return this.prisma.announcement.findMany({
      where: { publishFrom: { lte: now }, OR: [{ publishTo: null }, { publishTo: { gt: now } }] },
      orderBy: { publishFrom: "desc" }, take, select: { id: true, title: true, body: true, publishFrom: true },
    });
  }
}
