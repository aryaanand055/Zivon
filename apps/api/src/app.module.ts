import { Controller, Get, Module, ServiceUnavailableException } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuditModule } from "./audit/audit.service";
import { Public } from "./auth/decorators";
import { EventsModule } from "./attendance/attendance.events";
import { RewardsModule } from "./rewards/rewards.module";
import { SocialModule } from "./social/social.module";
import { AttendanceModule } from "./attendance/attendance.module";
import { AuthModule } from "./auth/auth.module";
import { JwtAuthGuard, RolesGuard } from "./auth/guards";
import { AnnouncementsModule } from "./announcements/announcements.module";
import { DisplayModule } from "./display/display.module";
import { MailModule } from "./mail/mail.module";
import { MerchModule } from "./merch/merch.module";
import { MeModule } from "./me/me.module";
import { NotificationsModule } from "./notifications/notifications.service";
import { PackagesModule } from "./packages/packages.module";
import { PaymentsModule } from "./payments/payments.module";
import { PeopleModule } from "./people/people.module";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module";
import { PrismaModule, PrismaService } from "./prisma/prisma.service";
import { SettingsModule } from "./settings/settings.module";
import { ReportsModule } from "./reports/reports.module";
import { StaffModule } from "./staff/staff.module";

@Controller()
class HealthController {
  constructor(private prisma: PrismaService) {}
  @Public() @SkipThrottle() @Get("health")
  health() { return { ok: true }; }
  /** For uptime monitors: checks the database and reports when the last device scan arrived. */
  @Public() @SkipThrottle() @Get("health/ready")
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const dev = await this.prisma.device.findMany({ where: { active: true }, select: { lastSeenAt: true } });
      const last = dev.map((d) => d.lastSeenAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
      return { ok: true, db: true, uptimeSeconds: Math.round(process.uptime()), deviceLastSeenAt: last ? new Date(last).toISOString() : null };
    } catch { throw new ServiceUnavailableException({ ok: false, db: false }); }
  }
}

// Further feature modules (people, subscriptions, payments, adms, attendance...) are added per build-plan phase.
@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ limit: Number(process.env.THROTTLE_LIMIT ?? 300), ttl: 60_000 }], skipIf: () => process.env.NODE_ENV === "test" }),
    PrismaModule, AuditModule, EventsModule, SettingsModule, AuthModule, PackagesModule, PeopleModule, SubscriptionsModule, PaymentsModule, AttendanceModule,
    NotificationsModule, MeModule, AnnouncementsModule, DisplayModule, RewardsModule, SocialModule, MerchModule, StaffModule, ReportsModule, MailModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
