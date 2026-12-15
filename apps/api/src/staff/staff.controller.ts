import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { attendanceQuery, staffActive, staffCreate, staffEdit, StaffService } from "./staff.service";

@Roles("ADMIN") @Controller("staff")
export class StaffController {
  constructor(private svc: StaffService) {}

  @Get() list() { return this.svc.list(); }

  // Declared before ":id" routes.
  @Get("attendance") attendance(@Query() q: unknown) { return this.svc.attendance(parse(attendanceQuery, q)); }

  @Post() create(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.create(parse(staffCreate, b), u.id, req.ip); }

  @Patch(":id") edit(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) {
    return this.svc.edit(id, parse(staffEdit, b), u, req.ip);
  }

  @Post(":id/active") @HttpCode(200)
  active(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) {
    const i = parse(staffActive, b);
    return this.svc.setActive(id, i.active, i.reason, u, req.ip);
  }

  @Post(":id/reset-password") @HttpCode(200)
  reset(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.resetPassword(id, u.id, req.ip); }
}
