import { Body, Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { z } from "zod";
import { parse } from "../common/validate";
import { AuthService, IssuedTokens } from "./auth.service";
import { AllowPasswordChange, AuthUser, CurrentUser, Public } from "./decorators";
import { ACCESS_COOKIE } from "./guards";

const REFRESH_COOKIE = "zivon_rt";
const REFRESH_PATH = "/api/auth";
const cookieBase = () => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.COOKIE_SECURE === "true" });

function setCookies(res: Response, t: IssuedTokens) {
  res.cookie(ACCESS_COOKIE, t.access, { ...cookieBase(), path: "/", maxAge: 15 * 60_000 });
  res.cookie(REFRESH_COOKIE, t.refresh, { ...cookieBase(), path: REFRESH_PATH, maxAge: t.ttlMs });
}
function clearCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase(), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase(), path: REFRESH_PATH });
}

const loginDto = z.object({ identifier: z.string().min(1).max(100), password: z.string().min(1).max(200), remember: z.boolean().optional() });
const changeDto = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) });
const forgotDto = z.object({ identifier: z.string().min(1).max(100) });
const resetDto = z.object({ identifier: z.string().min(1).max(100), code: z.string().regex(/^\d{6}$/), newPassword: z.string().min(1).max(200) });

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Post("login") @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const b = parse(loginDto, body);
    const r = await this.auth.login(b.identifier, b.password, req.headers["user-agent"], req.ip, b.remember === true);
    setCookies(res, r.tokens);
    return { user: r.user };
  }

  @Public() @Post("refresh") @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const r = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], req.headers["user-agent"]);
      setCookies(res, r.tokens);
      return { user: r.user };
    } catch (e) { clearCookies(res); throw e; }
  }

  @Public() @Post("logout") @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    clearCookies(res);
    return { ok: true };
  }

  @AllowPasswordChange() @Get("me")
  me(@CurrentUser() u: AuthUser) { return this.auth.me(u.id); }

  @AllowPasswordChange() @Post("change-password") @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async change(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const b = parse(changeDto, body);
    const r = await this.auth.changePassword(u.id, b.currentPassword, b.newPassword, req.headers["user-agent"], req.ip);
    setCookies(res, r.tokens);
    return { user: r.user };
  }

  @Public() @Post("forgot") @HttpCode(202) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgot(@Body() body: unknown, @Req() req: Request) {
    await this.auth.forgot(parse(forgotDto, body).identifier, req.ip);
    return { ok: true };
  }

  @Public() @Post("reset") @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async reset(@Body() body: unknown, @Req() req: Request) {
    const b = parse(resetDto, body);
    await this.auth.reset(b.identifier, b.code, b.newPassword, req.ip);
    return { ok: true };
  }
}
