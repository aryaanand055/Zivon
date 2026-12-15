import { Injectable } from "@nestjs/common";
import { addDays, isoDate, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { REPORT_KEYS } from "./reports.defs";
import { cellText, toPdf, toXlsx } from "./reports.export";
import { Period, ReportsService } from "./reports.service";

const LAST_RUN = "reports.last_run";

/** The period a scheduled report covers: the last finished Monday-Sunday week, or the last finished calendar month. */
export function schedulePeriod(cadence: "weekly" | "monthly", now: Date): { period: Period; id: string } {
  const today = todayIst(now);
  if (cadence === "weekly") {
    const thisMonday = addDays(today, -((today.getUTCDay() + 6) % 7));
    const from = addDays(thisMonday, -7);
    return { period: { from: isoDate(from), to: isoDate(addDays(thisMonday, -1)) }, id: isoDate(from) };
  }
  const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const from = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - 1, 1));
  return { period: { from: isoDate(from), to: isoDate(addDays(first, -1)) }, id: isoDate(from).slice(0, 7) };
}

@Injectable()
export class ReportsScheduler {
  constructor(private prisma: PrismaService, private settings: SettingsService, private reports: ReportsService) {}

  /** Called every few minutes. After 07:00 IST on Monday (weekly) and on the 1st (monthly), each goes out once. */
  async tick(now = new Date()) {
    const ist = new Date(now.getTime() + 330 * 60_000);
    if (ist.getUTCHours() < 7) return [];
    const s = await this.settings.all();
    const done: string[] = [];
    const last = ((await this.prisma.studioSetting.findUnique({ where: { key: LAST_RUN } }))?.valueJson ?? {}) as Record<string, string>;
    for (const [cadence, on, due] of [["weekly", s.report_weekly_email, ist.getUTCDay() === 1], ["monthly", s.report_monthly_email, ist.getUTCDate() === 1]] as const) {
      if (!on || !due) continue;
      const { id } = schedulePeriod(cadence, now);
      if (last[cadence] === id) continue;
      // Record first so a crash mid-send can't mail the same period twice.
      last[cadence] = id;
      await this.prisma.studioSetting.upsert({ where: { key: LAST_RUN }, create: { key: LAST_RUN, valueJson: last }, update: { valueJson: last } });
      await this.send(cadence, now);
      done.push(`${cadence}:${id}`);
    }
    return done;
  }

  /** Builds the scheduled reports and queues one email per active admin that has an email address. */
  async send(cadence: "weekly" | "monthly", now: Date) {
    const s = await this.settings.all();
    const keys = (s.report_scheduled_keys as string[]).filter((k) => REPORT_KEYS.includes(k));
    const { period } = schedulePeriod(cadence, now);
    const reports = [];
    for (const k of keys) reports.push(await this.reports.build(k, period));
    const studio = String(s.studio_name);
    const admins = await this.prisma.person.findMany({ where: { status: "active", email: { not: null }, staff: { is: { role: "admin", active: true } } }, select: { email: true, fullName: true } });
    if (!reports.length || !admins.length) return { queued: 0, reports: reports.length };
    const [xlsx, pdf] = await Promise.all([toXlsx(reports, studio), toPdf(reports, studio)]);
    const stem = `${studio.replace(/[^0-9a-z]+/gi, "-")}_${cadence}_${period.from}_to_${period.to}`;
    const highlights = reports.flatMap((r) => r.totals.slice(0, 3).map((t) => `${r.title}: ${t.label} ${cellText(t.value, t.type)}`));
    for (const a of admins)
      await this.prisma.emailOutbox.create({
        data: {
          to: a.email!, template: "report",
          payloadJson: {
            name: a.fullName, title: `${studio}: ${cadence} report, ${period.from} to ${period.to}`, period: { ...period }, highlights,
            attachments: [
              { filename: `${stem}.xlsx`, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", contentBase64: xlsx.toString("base64") },
              { filename: `${stem}.pdf`, contentType: "application/pdf", contentBase64: pdf.toString("base64") },
            ],
          },
        },
      });
    return { queued: admins.length, reports: reports.length, period };
  }
}
