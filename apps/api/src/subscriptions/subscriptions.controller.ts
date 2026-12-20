import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { adjustSchema, createSchema, SubscriptionsService } from "./subscriptions.service";

@Roles("ADMIN", "TRAINER")
@Controller("subscriptions")
export class SubscriptionsController {
  constructor(private svc: SubscriptionsService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query("personId", ParseUUIDPipe) personId: string) { return this.svc.listForPerson(personId, u); }

  // Preview of rule conflicts before the sale is created.
  @Get("check")
  check(@Query("personId", ParseUUIDPipe) personId: string, @Query("packageId", ParseUUIDPipe) packageId: string, @Query("startDate") startDate?: string) {
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) throw new BadRequestException({ code: "VALIDATION", message: "Invalid date" });
    return this.svc.checkCompatibility(personId, packageId, startDate ? new Date(startDate + "T00:00:00Z") : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z"));
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) { return this.svc.create(parse(createSchema, body), u, req.ip); }

  @Get(":id")
  get(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.svc.get(id, u); }

  @Roles("ADMIN") @Post(":id/write-off") @HttpCode(200)
  writeOff(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    const reason = typeof (body as { reason?: unknown })?.reason === "string" ? (body as { reason: string }).reason : "";
    if (reason.trim().length < 3) throw new BadRequestException({ code: "VALIDATION", message: "Give a short reason" });
    return this.svc.writeOff(id, reason, u, req.ip);
  }

  @Roles("ADMIN") @Post(":id/undo-write-off") @HttpCode(200)
  undoWriteOff(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.undoWriteOff(id, u, req.ip); }

  @Roles("ADMIN") @Post(":id/adjust") @HttpCode(200)
  adjust(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    return this.svc.adjust(id, parse(adjustSchema, body), u, req.ip);
  }
}
