import { Controller, Query, Get, Global, Module, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Post, HttpCode, Res } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../auth/decorators";
import { MailService } from "./mail.service";
import { SAMPLES, TEMPLATES, render } from "./templates";

@Roles("ADMIN") @Controller("mail")
export class MailController {
  constructor(private mail: MailService) {}
  /** Switch state, provider keys, and how many emails are waiting. */
  @Get("status") status() { return this.mail.status(); }
  @Get("templates") templates() { return Object.keys(TEMPLATES); }
  /** Look at a template with sample data. */
  @Get("preview/:template")
  async preview(@Param("template") t: string, @Query("type") type: string | undefined, @Res() res: Response) {
    if (!SAMPLES[t]) throw new NotFoundException({ code: "NOT_FOUND", message: "No such template" });
    res.type("html").send(render(t, await this.mail.studio(), type ? { ...SAMPLES[t], type } : SAMPLES[t]).html);
  }
  /** Sends the queue now. Still does nothing while MAIL_ENABLED is off. */
  @Post("process") @HttpCode(200) process() { return this.mail.processQueue(); }
}

@Global()
@Module({ controllers: [MailController], providers: [MailService], exports: [MailService] })
export class MailModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private mail: MailService) {}
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => { this.mail.processTests().then(() => this.mail.processQueue()).catch((e) => console.error("mail queue failed", e)); }, 60_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
