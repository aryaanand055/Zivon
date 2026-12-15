import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { createHash } from "crypto";
import { AttendanceService } from "../attendance/attendance.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";

/** ZKTeco verify codes: 1 fingerprint, 15 face. Everything else is stored as "other". Fingerprint and face are treated the same. */
const verifyName = (v: string) => (v === "1" ? "finger" : v === "15" ? "face" : "other");

@Injectable()
export class AdmsService {
  private log = new Logger("ADMS");
  constructor(private prisma: PrismaService, private settings: SettingsService, private attendance: AttendanceService) {}

  /** Only whitelisted, active serial numbers may talk to the server. */
  async device(sn: string | undefined) {
    if (!sn) throw new NotFoundException();
    const d = await this.prisma.device.findUnique({ where: { serialNumber: sn } });
    if (!d || !d.active) { this.log.warn(`rejected unknown device ${sn}`); throw new NotFoundException(); }
    await this.prisma.device.update({ where: { id: d.id }, data: { lastSeenAt: new Date() } });
    return d;
  }

  /** Reply to the device's first contact: tell it to push attendance logs in real time. */
  handshake(sn: string) {
    return ["GET OPTION FROM: " + sn, "ATTLOGStamp=None", "OPERLOGStamp=9999", "ErrorDelay=30", "Delay=10", "TransTimes=00:00;14:05", "TransInterval=1",
      "TransFlag=TransData AttLog", "Realtime=1", "Encrypt=0"].join("\n");
  }

  /** Parses ATTLOG lines ("PIN<TAB>time<TAB>status<TAB>verify<TAB>..."), stores each scan once, then processes. Returns how many were new. */
  async receive(deviceId: string, table: string | undefined, body: string, sn: string) {
    if ((table ?? "").toUpperCase() !== "ATTLOG") return 0;
    const offsetMin = (await this.settings.get("device_utc_offset_minutes")) as number;
    const newIds: string[] = [];
    for (const line of body.split(/\r?\n/)) {
      const parts = line.split("\t");
      if (parts.length < 2 || !parts[0].trim()) continue;
      const m = parts[1].trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
      if (!m) { this.log.warn(`bad time in line: ${line.slice(0, 80)}`); continue; }
      // The device clock has no zone; subtract the configured offset to get UTC.
      const scannedAt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - offsetMin * 60_000);
      const pin = parts[0].trim();
      const eventKey = createHash("sha1").update(`${sn}|${pin}|${parts[1].trim()}`).digest("hex");
      try {
        const r = await this.prisma.rawScanEvent.create({ data: { deviceId, deviceUserId: pin, scannedAt, verifyType: verifyName((parts[3] ?? "").trim()), rawPayload: line.slice(0, 500), eventKey } });
        newIds.push(r.id);
      } catch (e: any) { if (e?.code !== "P2002") throw e; } // already stored: the device re-sent it
    }
    if (newIds.length) await this.attendance.processPending(newIds);
    return newIds.length;
  }
}
