import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { parse } from "../common/validate";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { PackagesService, packageSchema, ruleSchema } from "./packages.service";

@Controller("packages")
export class PackagesController {
  constructor(private svc: PackagesService) {}

  // Members see active, non-custom packages only ("contact the front desk to buy").
  @Get()
  list(@CurrentUser() u: AuthUser, @Query("includeCustom") custom?: string) { return this.svc.list(u.role === "MEMBER", custom === "1"); }

  @Roles("ADMIN", "TRAINER") @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) { return this.svc.get(id); }

  @Roles("ADMIN") @Post()
  create(@Body() body: unknown, @CurrentUser() u: AuthUser, @Req() req: Request) {
    return this.svc.create(parse(packageSchema, body), u.id, req.ip);
  }

  @Roles("ADMIN") @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>, @CurrentUser() u: AuthUser, @Req() req: Request) {
    return this.svc.update(id, body ?? {}, u.id, req.ip);
  }

  @Roles("ADMIN") @Post(":id/rules")
  addRule(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @CurrentUser() u: AuthUser, @Req() req: Request) {
    const b = parse(ruleSchema, body);
    return this.svc.addRule(id, b.ruleType, b.otherPackageId, u.id, req.ip);
  }

  @Roles("ADMIN") @Delete(":id/rules/:ruleId") @HttpCode(200)
  async removeRule(@Param("id", ParseUUIDPipe) id: string, @Param("ruleId", ParseUUIDPipe) ruleId: string, @CurrentUser() u: AuthUser, @Req() req: Request) {
    await this.svc.removeRule(id, ruleId, u.id, req.ip);
    return { ok: true };
  }
}
