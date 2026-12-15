import { Controller, Get, Module } from "@nestjs/common";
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
import { MerchModule } from "./merch/merch.module";
import { MeModule } from "./me/me.module";
import { NotificationsModule } from "./notifications/notifications.service";
import { PackagesModule } from "./packages/packages.module";
import { PaymentsModule } from "./payments/payments.module";
import { PeopleModule } from "./people/people.module";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module";
import { PrismaModule } from "./prisma/prisma.service";
import { SettingsModule } from "./settings/settings.module";
import { ReportsModule } from "./reports/reports.module";
import { StaffModule } from "./staff/staff.module";

@Controller()
class HealthController {
  @Public() @Get("health")
  health() { return { ok: true }; }
}

// Further feature modules (people, subscriptions, payments, adms, attendance...) are added per build-plan phase.
@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ limit: 300, ttl: 60_000 }], skipIf: () => process.env.NODE_ENV === "test" }),
    PrismaModule, AuditModule, EventsModule, SettingsModule, AuthModule, PackagesModule, PeopleModule, SubscriptionsModule, PaymentsModule, AttendanceModule,
    NotificationsModule, MeModule, AnnouncementsModule, DisplayModule, RewardsModule, SocialModule, MerchModule, StaffModule, ReportsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
