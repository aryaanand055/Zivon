import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, ConflictException, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { PrismaService } from "../prisma/prisma.service";

const createDto = z.object({ serialNumber: z.string().trim().min(3).max(64), name: z.string().trim().min(1).max(60) });
const patchDto = z.object({ name: z.string().trim().min(1).max(60).optional(), active: z.boolean().optional() });

// Only devices registered here can push scans (ADMS locked by serial number).
@Roles("ADMIN")
@Controller("devices")
export class DevicesController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get() list() { return this.prisma.device.findMany({ orderBy: { createdAt: "asc" } }); }

  @Post()
  async create(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) {
    const body = parse(createDto, b);
    if (await this.prisma.device.findUnique({ where: { serialNumber: body.serialNumber } })) throw new ConflictException({ code: "DUPLICATE", message: "That serial number is already registered" });
    const d = await this.prisma.device.create({ data: body });
    await this.audit.log({ actorId: u.id, action: "device.create", entityType: "device", entityId: d.id, after: body, ip: req.ip });
    return d;
  }

  @Patch(":id")
  async patch(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) {
    const before = await this.prisma.device.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Device not found" });
    const d = await this.prisma.device.update({ where: { id }, data: parse(patchDto, b) });
    await this.audit.log({ actorId: u.id, action: "device.update", entityType: "device", entityId: id, before: { name: before.name, active: before.active }, after: { name: d.name, active: d.active }, ip: req.ip });
    return d;
  }
}
