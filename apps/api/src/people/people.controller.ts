import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { editSchema, ownContactSchema, PeopleService, registerSchema, statusSchema } from "./people.service";

@Controller("people")
export class PeopleController {
  constructor(private svc: PeopleService) {}

  // Own contact details (any logged-in person). Declared before ":id" routes.
  @Patch("me/contact")
  editOwn(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) {
    return this.svc.editOwnContact(u.id, parse(ownContactSchema, body), req.ip);
  }

  @Roles("ADMIN", "TRAINER") @Get()
  search(@CurrentUser() u: AuthUser, @Query("q") q?: string, @Query("status") status?: string) { return this.svc.search(q, status, u.role); }

  @Roles("ADMIN", "TRAINER") @Get("trainers")
  trainers() { return this.svc.trainers(); }

  // Live duplicate check for the registration wizard.
  @Roles("ADMIN", "TRAINER") @Get("check")
  check(@Query("phone") phone?: string, @Query("email") email?: string, @Query("deviceUserId") deviceUserId?: string) {
    return this.svc.conflicts({ phone, email, deviceUserId });
  }

  @Roles("ADMIN", "TRAINER") @Post("members")
  register(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) {
    return this.svc.register(parse(registerSchema, body), u.id, req.ip);
  }

  @Roles("ADMIN", "TRAINER") @Get(":id")
  profile(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.svc.profile(id, u); }

  @Roles("ADMIN") @Patch(":id")
  edit(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    return this.svc.edit(id, parse(editSchema, body), u.id, req.ip);
  }

  @Roles("ADMIN") @Post(":id/status") @HttpCode(200)
  status(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    const b = parse(statusSchema, body);
    return this.svc.setStatus(id, b.status, b.reason, u.id, req.ip);
  }

  @Roles("ADMIN") @Post(":id/reset-password") @HttpCode(200)
  reset(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.resetPassword(id, u.id, req.ip); }
}
