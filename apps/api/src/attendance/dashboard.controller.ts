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
    const [live, visitors, flagged, active, expiring, expired, open, pays, refunds] = await Promise.all([
      this.attendance.live(),
      this.prisma.attendanceSession.groupBy({ by: ["personId"], where: { day: today, status: { not: "voided" }, person: { staff: null } } }),
      this.attendance.flagged(),
      this.prisma.subscription.count({ where: { status: "active" } }),
      this.prisma.subscription.count({ where: { status: "active", endDate: { gte: today, lte: addDays(today, 7) } } }),
      this.prisma.subscription.count({ where: { status: "expired", endDate: { gte: addDays(today, -30) } } }),
      this.prisma.subscription.findMany({ where: { status: { in: ["pending", "scheduled", "active", "paused", "expired", "exhausted"] }, priceFinalPaise: { gt: 0 } }, include: { payments: { include: { refunds: true } }, person: { select: { id: true, fullName: true } } } }),
      this.prisma.payment.findMany({ where: { status: "recorded", receivedAt: { gte: istStart(monthStart) } }, select: { amountPaise: true, receivedAt: true } }),
      this.prisma.refund.findMany({ where: { issuedAt: { gte: istStart(monthStart) } }, select: { amountPaise: true, issuedAt: true } }),
    ]);
    const balances = open.map((s) => ({ subscriptionId: s.id, personId: s.person.id, name: s.person.fullName, packageName: s.packageName, duePaise: s.priceFinalPaise - netPaid(s.payments) })).filter((b) => b.duePaise > 0);
    const sum = (rows: { amountPaise: number }[]) => rows.reduce((t, r) => t + r.amountPaise, 0);
    const todayStart = istStart(today);
    return {
      occupancy: live.members.length,
      staffInside: live.staff.length,
      todaysVisitors: visitors.length,
      flaggedCount: flagged.length, flagged: flagged.slice(0, 10),
      memberships: { active, expiringIn7Days: expiring, expiredLast30Days: expired },
      balancesDue: { count: balances.length, totalPaise: balances.reduce((t, b) => t + b.duePaise, 0), top: balances.sort((a, b) => b.duePaise - a.duePaise).slice(0, 8) },
      revenue: {
        todayPaise: sum(pays.filter((p) => p.receivedAt >= todayStart)) - sum(refunds.filter((r) => r.issuedAt >= todayStart)),
        monthPaise: sum(pays) - sum(refunds),
      },
    };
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
