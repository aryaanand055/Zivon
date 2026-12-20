import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { PrismaService } from "../prisma/prisma.service";
import { AttendanceService } from "./attendance.service";

// Temporary testing tool: fakes a scan from the entrance device. The fake scan goes through the same
// processing as a real one (check in or out, flags, rewards, entrance screen), so it shows how the system reacts.
const SIM_SERIAL = "SIMULATOR-NOT-A-DEVICE";
const simDto = z.object({
  personId: z.string().uuid().optional(),
  deviceUserId: z.string().trim().min(1).max(20).optional(),
  at: z.string().datetime({ offset: true }).optional(),
  verifyType: z.enum(["finger", "face"]).default("finger"),
});

@Roles("ADMIN")
@Controller("attendance/simulate")
export class SimulatorController {
  constructor(private prisma: PrismaService, private svc: AttendanceService) {}

  private async device() {
    // Inactive, so nothing outside can push scans as this serial.
    return this.prisma.device.upsert({ where: { serialNumber: SIM_SERIAL }, update: {}, create: { serialNumber: SIM_SERIAL, name: "Scan simulator", active: false } });
  }

  @Post() @HttpCode(200)
  async scan(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) {
    const body = parse(simDto, b);
    let deviceUserId = body.deviceUserId;
    let name: string | null = null;
    if (body.personId) {
      const p = await this.prisma.person.findUnique({ where: { id: body.personId }, include: { member: true, staff: true } });
      if (!p) throw new BadRequestException({ code: "NOT_FOUND", message: "Person not found" });
      name = p.fullName;
      deviceUserId = p.staff?.deviceUserId ?? p.member?.deviceUserId ?? undefined;
      if (!deviceUserId) throw new BadRequestException({ code: "NO_DEVICE_ID", message: `${p.fullName} has no biometric ID yet. Set one on their profile first, or use "Scan an unknown ID".` });
    }
    if (!deviceUserId) throw new BadRequestException({ code: "VALIDATION", message: "Choose a member or enter a device ID" });
    const dev = await this.device();
    const scannedAt = body.at ? new Date(body.at) : new Date();
    const raw = await this.prisma.rawScanEvent.create({ data: { deviceId: dev.id, deviceUserId, scannedAt, verifyType: body.verifyType, rawPayload: "simulated", eventKey: `sim:${crypto.randomUUID()}` } });
    const result = (await this.svc.processRaw(raw.id)) ?? "unknown";
    const session = await this.prisma.attendanceSession.findFirst({ where: { rawScanEventId: raw.id }, select: { flags: true } });
    await this.prisma.auditLog.create({ data: { actorId: u.id, action: "attendance.simulate", entityType: "raw_scan_event", entityId: raw.id, afterJson: { deviceUserId, result, at: scannedAt.toISOString() }, ip: req.ip ?? null } }).catch(() => {});
    return { id: raw.id, name, deviceUserId, result, flags: session?.flags ?? [], at: scannedAt.toISOString() };
  }

  @Get()
  async recent() {
    const rows = await this.prisma.rawScanEvent.findMany({ where: { rawPayload: "simulated" }, orderBy: { receivedAt: "desc" }, take: 15 });
    const ids = [...new Set(rows.map((r) => r.deviceUserId))];
    const [members, staff] = await Promise.all([
      this.prisma.member.findMany({ where: { deviceUserId: { in: ids } }, select: { deviceUserId: true, person: { select: { fullName: true } } } }),
      this.prisma.staff.findMany({ where: { deviceUserId: { in: ids } }, select: { deviceUserId: true, person: { select: { fullName: true } } } }),
    ]);
    const nameOf = new Map<string, string>([...members, ...staff].map((m) => [m.deviceUserId!, m.person.fullName]));
    return rows.map((r) => ({ id: r.id, name: nameOf.get(r.deviceUserId) ?? null, deviceUserId: r.deviceUserId, at: r.scannedAt.toISOString(), verifyType: r.verifyType, result: r.processResult }));
  }

  /** Voids every visit that came from a fake scan, so XP and streaks return to normal. */
  @Post("clear") @HttpCode(200)
  async clear(@CurrentUser() u: AuthUser, @Req() req: Request) {
    const sessions = await this.prisma.attendanceSession.findMany({ where: { status: { not: "voided" }, rawScan: { rawPayload: "simulated" } }, select: { id: true } });
    for (const s of sessions) await this.svc.voidSession(s.id, "Simulated scan removed", { id: u.id, role: u.role }, req.ip);
    await this.prisma.rawScanEvent.updateMany({ where: { rawPayload: "simulated", processResult: { not: "simulated_cleared" } }, data: { processResult: "simulated_cleared" } });
    return { cleared: sessions.length };
  }
}
