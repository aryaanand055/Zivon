import { BadRequestException, Injectable } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { SETTING_KEYS, SETTINGS, SettingKey } from "./settings.defs";

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async all(): Promise<Record<string, unknown>> {
    const rows = await this.prisma.studioSetting.findMany();
    const out: Record<string, unknown> = Object.fromEntries(SETTING_KEYS.map((k) => [k, SETTINGS[k].default]));
    for (const r of rows) if (r.key in SETTINGS) out[r.key] = r.valueJson;
    return out;
  }

  async get<K extends SettingKey>(key: K) { return (await this.all())[key]; }

  async update(patch: Record<string, unknown>, actorId: string, ip?: string) {
    const unknown = Object.keys(patch).filter((k) => !(k in SETTINGS));
    if (unknown.length) throw new BadRequestException({ code: "VALIDATION", message: `Unknown setting: ${unknown.join(", ")}` });
    const errors: string[] = [];
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      const r = SETTINGS[k as SettingKey].schema.safeParse(v);
      if (r.success) clean[k] = r.data;
      else errors.push(`${k}: ${r.error.issues.map((i) => i.message).join(", ")}`);
    }
    if (errors.length) throw new BadRequestException({ code: "VALIDATION", message: errors.join("; ") });
    const before = await this.all();
    await this.prisma.$transaction(Object.entries(clean).map(([key, value]) =>
      this.prisma.studioSetting.upsert({ where: { key }, create: { key, valueJson: value as never }, update: { valueJson: value as never } })));
    const changed = Object.keys(clean).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(clean[k]));
    if (changed.length)
      await this.audit.log({
        actorId, action: "settings.update", entityType: "studio_setting", ip,
        before: Object.fromEntries(changed.map((k) => [k, before[k]])),
        after: Object.fromEntries(changed.map((k) => [k, clean[k]])),
      });
    return this.all();
  }
}
