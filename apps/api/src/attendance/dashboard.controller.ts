import { Controller, Get } from "@nestjs/common";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { addDays, netPaid, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";
import { AttendanceService } from "./attendance.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private prisma: PrismaService, private attendance: AttendanceService, private subs: SubscriptionsService) {}

  // B1. Low-stock items arrive with merchandise (Phase 8).
  @Roles("ADMIN") @Get()
  async admin() {
    await this.subs.syncStatuses();
    const today = todayIst();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const istStart = (d: Date) => new Date(d.getTime() - 330 * 60_000);
    const [live, visitors, flagged, active, expiring, expired, open, pays, refunds, soon, month, latest, sold] = await Promise.all([
      this.attendance.live(),
      this.prisma.attendanceSession.groupBy({ by: ["personId"], where: { day: today, status: { not: "voided" }, person: { staff: null } } }),
      this.attendance.flagged(),
      this.prisma.subscription.count({ where: { status: "active" } }),
      this.prisma.subscription.count({ where: { status: "active", endDate: { gte: today, lte: addDays(today, 7) } } }),
      this.prisma.subscription.count({ where: { status: "expired", endDate: { gte: addDays(today, -30) } } }),
      this.prisma.subscription.findMany({ where: { status: { in: ["pending", "scheduled", "active", "paused", "expired", "exhausted"] }, priceFinalPaise: { gt: 0 } }, include: { payments: { include: { refunds: true } }, person: { select: { id: true, fullName: true } } } }),
      this.prisma.payment.findMany({ where: { status: "recorded", receivedAt: { gte: istStart(monthStart) } }, select: { amountPaise: true, receivedAt: true } }),
      this.prisma.refund.findMany({ where: { issuedAt: { gte: istStart(monthStart) } }, select: { amountPaise: true, issuedAt: true } }),
      this.prisma.subscription.findMany({ where: { status: "active", endDate: { gte: today, lte: addDays(today, 7) } }, orderBy: { endDate: "asc" }, take: 5,
        select: { id: true, endDate: true, packageName: true, package: { select: { code: true } }, person: { select: { id: true, fullName: true } } } }),
      this.prisma.attendanceSession.findMany({ where: { day: { gte: monthStart, lte: today }, status: { not: "voided" }, person: { staff: null } }, select: { checkInAt: true } }),
      this.prisma.attendanceSession.findMany({ where: { status: { not: "voided" } }, orderBy: { checkInAt: "desc" }, take: 5, select: { id: true, checkInAt: true, checkOutAt: true, person: { select: { id: true, fullName: true } } } }),
      this.prisma.subscription.findMany({ where: { startDate: { gte: addDays(today, -90) }, status: { notIn: ["cancelled"] } }, select: { packageName: true, package: { select: { code: true } } } }),
    ]);
    const balances = this.dues(open);
    const sum = (rows: { amountPaise: number }[]) => rows.reduce((t, r) => t + r.amountPaise, 0);
    const todayStart = istStart(today);
    return {
      occupancy: live.members.length,
      staffInside: live.staff.length,
      todaysVisitors: visitors.length,
      flaggedCount: flagged.length, flagged: flagged.slice(0, 10),
      endingSoon: soon.map((s) => ({ subscriptionId: s.id, personId: s.person.id, name: s.person.fullName, code: s.package?.code ?? null, packageName: s.packageName, endDate: s.endDate })),
      hourly: Array.from({ length: 24 }, (_, h) => month.filter((m) => new Date(m.checkInAt.getTime() + 330 * 60_000).getUTCHours() === h).length),
      latest: latest.map((l) => ({ id: l.id, personId: l.person.id, name: l.person.fullName, checkInAt: l.checkInAt, checkOutAt: l.checkOutAt })),
      popular: (() => { const m = new Map<string, { name: string; code: string | null; n: number }>(); for (const x of sold) { const k = x.packageName; const e = m.get(k) ?? { name: k, code: x.package?.code ?? null, n: 0 }; e.n++; m.set(k, e); } return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 5); })(),
      memberships: { active, expiringIn7Days: expiring, expiredLast30Days: expired },
      balancesDue: { count: balances.length, totalPaise: balances.reduce((t, b) => t + b.duePaise, 0), top: balances.slice(0, 5) },
      revenue: {
        todayPaise: sum(pays.filter((p) => p.receivedAt >= todayStart)) - sum(refunds.filter((r) => r.issuedAt >= todayStart)),
        monthPaise: sum(pays) - sum(refunds),
      },
    };
  }

  private dues(open: { id: string; packageName: string; priceFinalPaise: number; payments: Parameters<typeof netPaid>[0]; person: { id: string; fullName: string } }[]) {
    return open.map((s) => ({ subscriptionId: s.id, personId: s.person.id, name: s.person.fullName, packageName: s.packageName, duePaise: s.priceFinalPaise - netPaid(s.payments) }))
      .filter((b) => b.duePaise > 0).sort((a, b) => b.duePaise - a.duePaise);
  }

  /** Every unpaid balance, largest first, for the Balances due page. */
  @Roles("ADMIN") @Get("balances")
  async balances() {
    await this.subs.syncStatuses();
    const open = await this.prisma.subscription.findMany({ where: { status: { in: ["pending", "scheduled", "active", "paused", "expired", "exhausted"] }, priceFinalPaise: { gt: 0 } }, include: { payments: { include: { refunds: true } }, person: { select: { id: true, fullName: true } } } });
    const rows = this.dues(open);
    return { count: rows.length, totalPaise: rows.reduce((t, b) => t + b.duePaise, 0), rows };
  }

  // B2: a trainer's own clients with sessions left and expiry.
  @Roles("ADMIN", "TRAINER") @Get("trainer")
  async trainer(@CurrentUser() u: AuthUser) {
    await this.subs.syncStatuses();
    const rows = await this.prisma.subscription.findMany({
      where: { trainerId: u.id, status: { in: ["pending", "scheduled", "active", "paused"] } },
      include: { person: { select: { id: true, fullName: true, member: { select: { memberCode: true } } } }, _count: { select: { sessionUses: { where: { voidedAt: null } } } } },
      orderBy: { endDate: "asc" },
    });
    return rows.map((s) => ({
      subscriptionId: s.id, personId: s.person.id, name: s.person.fullName, memberCode: s.person.member?.memberCode ?? null, packageName: s.packageName, status: s.status,
      endDate: s.endDate, sessionsTotal: s.sessionsTotal, sessionsUsed: s._count.sessionUses, sessionsLeft: s.sessionsTotal == null ? null : s.sessionsTotal - s._count.sessionUses,
    }));
  }
}
