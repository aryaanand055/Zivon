import { BadRequestException, NotFoundException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { parse } from "../common/validate";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "./settings.service";

const holidayDto = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().min(1).max(100) });
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

@Controller()
export class SettingsController {
  constructor(private settings: SettingsService, private prisma: PrismaService, private audit: AuditService) {}

  // Any logged-in staff may read (trainers need hours); only admins change.
  @Roles("ADMIN", "TRAINER") @Get("settings")
  get() { return this.settings.all(); }

  @Roles("ADMIN") @Put("settings")
  update(@Body() body: unknown, @CurrentUser() u: AuthUser, @Req() req: Request) {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequestException({ code: "VALIDATION", message: "Expected an object" });
    return this.settings.update(body as Record<string, unknown>, u.id, req.ip);
  }

  @Roles("ADMIN", "TRAINER") @Get("holidays")
  holidays() { return this.prisma.studioHoliday.findMany({ orderBy: { date: "asc" } }); }

  @Roles("ADMIN") @Post("holidays")
  async addHoliday(@Body() body: unknown, @CurrentUser() u: AuthUser, @Req() req: Request) {
    const b = parse(holidayDto, body);
    const date = new Date(b.date + "T00:00:00Z");
    if (isNaN(date.getTime())) throw new BadRequestException({ code: "VALIDATION", message: "Invalid date" });
    if (await this.prisma.studioHoliday.findUnique({ where: { date } }))
      throw new BadRequestException({ code: "DUPLICATE", message: "That date is already a holiday" });
    const h = await this.prisma.studioHoliday.create({ data: { date, name: b.name } });
    await this.audit.log({ actorId: u.id, action: "holiday.create", entityType: "studio_holiday", entityId: h.id, after: b, ip: req.ip });
    return h;
  }

  // Past holidays already consumed streak freezes, so only future ones can be removed.
  @Roles("ADMIN") @Delete("holidays/:id") @HttpCode(200)
  async removeHoliday(@Param("id") id: string, @CurrentUser() u: AuthUser, @Req() req: Request) {
    const h = await this.prisma.studioHoliday.findUnique({ where: { id } });
    if (!h) throw new NotFoundException({ code: "NOT_FOUND", message: "Holiday not found" });
    if (h.date <= todayUtc()) throw new BadRequestException({ code: "PAST_HOLIDAY", message: "Past or current holidays can't be removed" });
    await this.prisma.studioHoliday.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: "holiday.delete", entityType: "studio_holiday", entityId: id, before: h, ip: req.ip });
    return { ok: true };
  }
}
