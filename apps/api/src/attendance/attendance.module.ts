import { Module, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AdmsController } from "../adms/adms.controller";
import { AdmsService } from "../adms/adms.service";
import { NotificationsService } from "../notifications/notifications.service";
import { todayIst } from "../common/billing";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { AttendanceController } from "./attendance.controller";
import { AttendanceEvents } from "./attendance.events";
import { AttendanceService } from "./attendance.service";
import { DashboardController } from "./dashboard.controller";
import { DevicesController } from "./devices.controller";

@Module({
  imports: [SubscriptionsModule],
  controllers: [AdmsController, AttendanceController, DevicesController, DashboardController],
  providers: [AttendanceService, AttendanceEvents, AdmsService],
  exports: [AttendanceService, AttendanceEvents],
})
export class AttendanceModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private attendance: AttendanceService, private notes: NotificationsService) {}

  // Every 5 minutes: close forgotten check-outs and retry scans that failed to process.
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => {
      this.attendance.autocloseStale().catch(() => {});
      this.attendance.processPending().catch(() => {});
      this.notes.expiryReminders(todayIst()).catch(() => {});
    }, 5 * 60_000);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
