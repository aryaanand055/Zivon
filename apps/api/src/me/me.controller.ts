import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Patch, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { NOTIFICATION_TYPES, NotificationsService, NotificationType } from "../notifications/notifications.service";
import { bodyGoalSchema, deletionSchema, MeService, measurementSchema, monthSchema, privacySchema, visitGoalSchema } from "./me.service";

const prefSchema = z.object({ type: z.enum(Object.keys(NOTIFICATION_TYPES) as [NotificationType, ...NotificationType[]]), emailEnabled: z.boolean() });
const readSchema = z.object({ ids: z.array(z.string().uuid()).max(100).optional() });

/** Everything a member sees about themself. Each route works on the logged-in member only. */
@Roles("MEMBER") @Controller("me")
export class MeController {
  constructor(private svc: MeService, private notes: NotificationsService) {}

  @Get("home") home(@CurrentUser() u: AuthUser) { return this.svc.home(u.id); }
  @Get("attendance") attendance(@CurrentUser() u: AuthUser, @Query() q: unknown) { return this.svc.attendance(u.id, parse(monthSchema, q).month); }
  @Put("goal/visits") visitGoal(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.svc.setVisitGoal(u.id, parse(visitGoalSchema, b).target); }
  @Delete("goal/visits") @HttpCode(200) clearVisitGoal(@CurrentUser() u: AuthUser) { return this.svc.clearVisitGoal(u.id); }

  @Get("measurements") measurements(@CurrentUser() u: AuthUser) { return this.svc.measurements(u.id); }
  @Post("measurements") addMeasurement(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.addMeasurement(u.id, parse(measurementSchema, b), u.id, req.ip); }
  @Delete("measurements/:id") @HttpCode(200)
  deleteMeasurement(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.deleteMeasurement(u.id, id, u.id, req.ip); }
  @Put("goals/body") bodyGoal(@CurrentUser() u: AuthUser, @Body() b: unknown) { const g = parse(bodyGoalSchema, b); return this.svc.setBodyGoal(u.id, g.field, g.target); }
  @Delete("goals/body/:field") @HttpCode(200) clearBodyGoal(@CurrentUser() u: AuthUser, @Param("field") f: string) { return this.svc.clearBodyGoal(u.id, f); }

  @Get("memberships") memberships(@CurrentUser() u: AuthUser) { return this.svc.memberships(u.id); }
  @Get("payments/:id/invoice.pdf")
  async pdf(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, filename } = await this.svc.invoicePdf(u.id, id);
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${filename}"`, "Content-Length": String(buffer.length) }).send(buffer);
  }
  @Post("payments/:id/resend") @HttpCode(200)
  resend(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.resendInvoice(u.id, id, req.ip); }

  @Get("profile") profile(@CurrentUser() u: AuthUser) { return this.svc.profile(u.id); }
  @Patch("privacy") privacy(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.setPrivacy(u.id, parse(privacySchema, b), req.ip); }
  @Post("request-deletion") @HttpCode(200)
  deletion(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.requestDeletion(u.id, parse(deletionSchema, b).password, req.ip); }

  @Get("notifications") notifications(@CurrentUser() u: AuthUser) { return this.notes.list(u.id); }
  @Post("notifications/read") @HttpCode(200) read(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.notes.markRead(u.id, parse(readSchema, b ?? {}).ids); }
  @Get("notification-prefs") prefs(@CurrentUser() u: AuthUser) { return this.notes.prefs(u.id); }
  @Put("notification-prefs") setPref(@CurrentUser() u: AuthUser, @Body() b: unknown) { const p = parse(prefSchema, b); return this.notes.setPref(u.id, p.type, p.emailEnabled); }

  @Get("announcements") announcements() { return this.svc.announcements(); }
  @Get("studio") studio() { return this.svc.studio(); }
}
