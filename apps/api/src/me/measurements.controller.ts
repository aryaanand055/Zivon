import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { PrismaService } from "../prisma/prisma.service";
import { MeService, measurementSchema } from "./me.service";

/** A member's measurements as staff see them: admins for anyone, trainers only for their own PT clients. */
@Roles("ADMIN", "TRAINER") @Controller("people/:id/measurements")
export class StaffMeasurementsController {
  constructor(private svc: MeService, private prisma: PrismaService) {}

  private async check(id: string, u: AuthUser) {
    const p = await this.prisma.person.findUnique({ where: { id }, select: { kind: true } });
    if (!p || p.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    if (u.role === "TRAINER" && !(await this.prisma.subscription.findFirst({ where: { personId: id, trainerId: u.id }, select: { id: true } })))
      throw new ForbiddenException({ code: "FORBIDDEN", message: "Trainers can only open measurements of their own clients" });
  }

  @Get() async list(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { await this.check(id, u); return this.svc.measurements(id); }
  @Post() async add(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) {
    await this.check(id, u);
    return this.svc.addMeasurement(id, parse(measurementSchema, b), u.id, req.ip);
  }
}
