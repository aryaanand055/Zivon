import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { AuditService } from "../audit/audit.service";
import { SettingsService } from "../settings/settings.service";
import { toPdf, toXlsx } from "./reports.export";
import { ReportsScheduler } from "./reports.scheduler";
import { ReportsService } from "./reports.service";

const q = z.object({ from: z.string().optional(), to: z.string().optional(), format: z.enum(["json", "xlsx", "pdf"]).default("json") });

@Roles("ADMIN") @Controller("reports")
export class ReportsController {
  constructor(private svc: ReportsService, private settings: SettingsService, private sched: ReportsScheduler, private audit: AuditService) {}

  @Get() list() { return this.svc.list(); }

  /** Sends the scheduled bundle for the last finished week or month to every active admin, right now. */
  @Post("send-now/:cadence") @HttpCode(200)
  async sendNow(@Param("cadence") cadence: string, @CurrentUser() u: AuthUser) {
    if (cadence !== "weekly" && cadence !== "monthly") throw new BadRequestException({ code: "VALIDATION", message: "Use weekly or monthly" });
    const r = await this.sched.send(cadence, new Date());
    await this.audit.log({ actorId: u.id, action: "report.send_now", entityType: "report", after: { cadence, ...r } });
    return r;
  }

  @Get(":key")
  async get(@Param("key") key: string, @Query() query: unknown, @CurrentUser() u: AuthUser, @Res() res: Response) {
    const i = parse(q, query);
    const report = await this.svc.build(key, this.svc.period(i.from, i.to));
    if (i.format === "json") return res.json(report);
    const studio = String(await this.settings.get("studio_name"));
    const file = `${key}_${report.subtitle.replace(/[^0-9a-z]+/gi, "-").replace(/^-|-$/g, "")}`;
    await this.audit.log({ actorId: u.id, action: "report.export", entityType: "report", entityId: key, after: { format: i.format, subtitle: report.subtitle } });
    if (i.format === "xlsx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${file}.xlsx"`);
      return res.send(await toXlsx([report], studio));
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${file}.pdf"`);
    return res.send(await toPdf([report], studio));
  }
}
