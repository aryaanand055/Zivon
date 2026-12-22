import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { render, Studio } from "./templates";

const MAX_ATTEMPTS = 5;
const BATCH = 20;

/**
 * Sends queued emails from email_outbox.
 * Off by default: nothing leaves the server unless MAIL_ENABLED=true AND the provider keys are set.
 * Provider: Brevo transactional API (BREVO_API_KEY). MAIL_FROM_EMAIL must be a verified sender in Brevo.
 */
@Injectable()
export class MailService {
  private log = new Logger("Mail");
  private running = false;
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  enabled() { return process.env.MAIL_ENABLED === "true" && !!process.env.BREVO_API_KEY && !!process.env.MAIL_FROM_EMAIL; }

  async studio(): Promise<Studio> {
    const s = await this.settings.all();
    return {
      name: String(s.studio_name ?? "Zivon Fitness Studio"), phone: String(s.studio_phone || "9894499999, 9994179939"), address: String(s.studio_address || "7, Manikaraj Thottam, Kalapatti Main Rd, Coimbatore 641048"),
      webUrl: process.env.PUBLIC_WEB_URL || "https://www.zivonfitness.com",
    };
  }

  async status() {
    const groups = await this.prisma.emailOutbox.groupBy({ by: ["status"], _count: true });
    return { enabled: this.enabled(), switchOn: process.env.MAIL_ENABLED === "true", provider: "brevo", keysSet: !!process.env.BREVO_API_KEY && !!process.env.MAIL_FROM_EMAIL, queue: Object.fromEntries(groups.map((g) => [g.status, g._count])) };
  }

  /**
   * One-off test emails: only rows inserted by hand with status "test". Works while MAIL_ENABLED is off
   * and never touches the queued member mail ("pending").
   */
  async processTests() {
    if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM_EMAIL) return;
    const rows = await this.prisma.emailOutbox.findMany({ where: { status: "test" }, take: 5 });
    for (const r of rows) {
      // Claim first so a row is never sent twice.
      const claim = await this.prisma.emailOutbox.updateMany({ where: { id: r.id, status: "test" }, data: { status: "test_sending", attempts: { increment: 1 } } });
      if (!claim.count) continue;
      try {
        const m = render(r.template, await this.studio(), r.payloadJson as any);
        await this.deliver(r.to, m.subject, m.html, m.text);
        await this.prisma.emailOutbox.update({ where: { id: r.id }, data: { status: "sent", sentAt: new Date() } });
        this.log.log(`test email ${r.id} sent`);
      } catch (e: any) {
        this.log.warn(`test email ${r.id} failed: ${e?.message}`);
        await this.prisma.emailOutbox.update({ where: { id: r.id }, data: { status: "test_failed" } });
      }
    }
  }

  /** Sends up to one batch of pending emails. Does nothing while the switch is off. */
  async processQueue(): Promise<{ sent: number; failed: number; skipped?: string }> {
    if (!this.enabled()) return { sent: 0, failed: 0, skipped: "mail is switched off" };
    if (this.running) return { sent: 0, failed: 0, skipped: "already running" };
    this.running = true;
    let sent = 0, failed = 0;
    try {
      const studio = await this.studio();
      const rows = await this.prisma.emailOutbox.findMany({ where: { status: "pending", attempts: { lt: MAX_ATTEMPTS } }, orderBy: { createdAt: "asc" }, take: BATCH });
      for (const r of rows) {
        try {
          const payload = r.payloadJson as any;
          const m = render(r.template, studio, payload);
          await this.deliver(r.to, m.subject, m.html, m.text, payload?.attachments);
          await this.prisma.emailOutbox.update({ where: { id: r.id }, data: { status: "sent", sentAt: new Date(), attempts: { increment: 1 } } });
          sent++;
        } catch (e: any) {
          failed++;
          this.log.warn(`email ${r.id} (${r.template}) failed: ${e?.message}`);
          await this.prisma.emailOutbox.update({ where: { id: r.id }, data: { attempts: { increment: 1 }, status: r.attempts + 1 >= MAX_ATTEMPTS ? "failed" : "pending" } });
        }
      }
    } finally { this.running = false; }
    return { sent, failed };
  }

  private async deliver(to: string, subject: string, html: string, text: string, attachments?: { filename: string; contentBase64: string }[]) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM_EMAIL, name: process.env.MAIL_FROM_NAME || (await this.studio()).name },
        to: [{ email: to }], subject, htmlContent: html, textContent: text,
        ...(process.env.MAIL_REPLY_TO ? { replyTo: { email: process.env.MAIL_REPLY_TO } } : {}),
        ...(attachments?.length ? { attachment: attachments.map((a) => ({ name: a.filename, content: a.contentBase64 })) } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
