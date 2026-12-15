import { Controller, Get, MessageEvent, Param, Post, Req, Sse } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Request } from "express";
import { Observable, map } from "rxjs";
import { AuthUser, CurrentUser, Public, Roles } from "../auth/decorators";
import { DisplayService } from "./display.service";

@Controller("display")
export class DisplayController {
  constructor(private svc: DisplayService) {}

  // Admin: the secret link for the entrance screen. Regenerating it switches the old link off.
  @Roles("ADMIN") @Get("link")
  async link() { return { token: await this.svc.token() }; }

  @Roles("ADMIN") @Post("link/regenerate")
  async regenerate(@CurrentUser() u: AuthUser, @Req() req: Request) { return { token: await this.svc.regenerate(u.id, req.ip) }; }

  // The screen itself: no login, the token in the link is the only key.
  @Public() @Get(":token/snapshot")
  async snapshot(@Param("token") token: string) { await this.svc.check(token); return this.svc.snapshot(); }

  @Public() @SkipThrottle() @Sse(":token/stream")
  async stream(@Param("token") token: string): Promise<Observable<MessageEvent>> {
    await this.svc.check(token);
    return this.svc.stream().pipe(map((e) => ({ data: e }) as MessageEvent));
  }
}
