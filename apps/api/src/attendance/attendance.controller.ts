import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { z } from "zod";
import { AttendanceService, editSchema, manualSchema, reasonSchema, reviewSchema } from "./attendance.service";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

@Roles("ADMIN")
@Controller("attendance")
export class AttendanceController {
  constructor(private svc: AttendanceService) {}

  @Get("live") live() { return this.svc.live(); }

  @Get("sessions")
  sessions(@Query("date") d?: string, @Query("kind") kind?: string, @Query("personId") personId?: string) {
    if (d && !date.safeParse(d).success) throw new BadRequestException({ code: "VALIDATION", message: "Invalid date" });
    return this.svc.sessions({ date: d, kind, personId });
  }

  @Get("flagged") flagged() { return this.svc.flagged(); }
  @Get("feed") feed(@Query("limit") limit?: string) { return this.svc.feed(limit ? Number(limit) : 30); }
  @Get("sessions/:id/impact") impact(@Param("id", ParseUUIDPipe) id: string) { return this.svc.impact(id); }

  @Post("sessions")
  create(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.manualCreate(parse(manualSchema, b), u, req.ip); }

  @Patch("sessions/:id")
  edit(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.edit(id, parse(editSchema, b), u, req.ip); }

  @Post("sessions/:id/void") @HttpCode(200)
  void(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.voidSession(id, parse(reasonSchema, b).reason, u, req.ip); }

  @Post("sessions/:id/review") @HttpCode(200)
  review(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.review(id, parse(reviewSchema, b).note, u, req.ip); }

  @Post("session-uses/:id/void") @HttpCode(200)
  voidUse(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.voidUse(id, parse(reasonSchema, b).reason, u, req.ip); }

  // Manual PT deduction: admins, and trainers for their own clients.
  @Roles("ADMIN", "TRAINER") @Post("subscriptions/:id/use-session")
  use(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.useSession(id, u, req.ip); }
}
