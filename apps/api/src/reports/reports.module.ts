import { Module, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ReportsController } from "./reports.controller";
import { ReportsScheduler } from "./reports.scheduler";
import { ReportsService } from "./reports.service";

@Module({ controllers: [ReportsController], providers: [ReportsService, ReportsScheduler], exports: [ReportsService, ReportsScheduler] })
export class ReportsModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private sched: ReportsScheduler) {}
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => { this.sched.tick().catch((e) => console.error("scheduled reports failed", e)); }, 10 * 60_000);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
