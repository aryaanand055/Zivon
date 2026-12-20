import { Module, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AdmsController } from "../adms/adms.controller";
import { AdmsService } from "../adms/adms.service";
import { RewardsService } from "../rewards/rewards.service";
import { NotificationsService } from "../notifications/notifications.service";
import { todayIst } from "../common/billing";
import { RewardsModule } from "../rewards/rewards.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { DashboardController } from "./dashboard.controller";
import { DevicesController } from "./devices.controller";
import { SimulatorController } from "./simulator.controller";

@Module({
  imports: [SubscriptionsModule, RewardsModule],
  controllers: [AdmsController, AttendanceController, DevicesController, DashboardController, SimulatorController],
  providers: [AttendanceService, AdmsService],
  exports: [AttendanceService],
})
export class AttendanceModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private attendance: AttendanceService, private notes: NotificationsService, private rewards: RewardsService) {}

  // Every 5 minutes: close forgotten check-outs and retry scans that failed to process.
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => {
      this.attendance.autocloseStale().catch(() => {});
      this.attendance.processPending().catch(() => {});
      this.notes.expiryReminders(todayIst()).catch(() => {});
      this.rolloverIfDue();
    }, 5 * 60_000);
  }
  private lastRollover = 0;
  /** Streak weeks close on Sunday night, so catch up everyone with recent visits about every 30 minutes. */
  private rolloverIfDue() {
    if (Date.now() - this.lastRollover < 30 * 60_000) return;
    this.lastRollover = Date.now();
    this.rewards.reconcileRecent().catch(() => {});
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
