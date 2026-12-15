import { Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { Observable, concatMap, filter, from, map, merge, interval } from "rxjs";
import { CharacterService } from "../rewards/character.service";
import { AuditService } from "../audit/audit.service";
import { AttendanceEvents } from "../attendance/attendance.events";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";

const KEY = "display_token";

/** What the public screen may know about someone inside. No phone, no email, no real ids, no reason for a notice. */
export interface ScreenPerson {
  id: string;                         // attendance session id, only meaningful on the screen
  role: "member" | "staff";
  tag: string | null;                 // staff tag text
  seed: number;                       // a look for members who never opened the character page
  look: Record<string, unknown> | null; // the member's chosen look (character generator options)
  entrance: string | null;
  exit: string | null;
  effect: string | null;
  label: string | null;               // equipped title and badge text
  name: string | null;                // only when the member chose to show it
  notice: null | "front_desk";
}
export type ScreenEvent =
  | { type: "check_in"; person: ScreenPerson }
  | { type: "check_out"; id: string; exit: string | null }
  | { type: "milestone"; id: string; kind: string }
  | { type: "ping" };

const seedOf = (personId: string) => createHash("sha256").update("screen:" + personId).digest().readUInt32BE(0);

@Injectable()
export class DisplayService {
  constructor(private prisma: PrismaService, private events: AttendanceEvents, private settings: SettingsService, private audit: AuditService, private chars: CharacterService) {}

  // ---- the secret link ----
  async token(): Promise<string> {
    const row = await this.prisma.studioSetting.findUnique({ where: { key: KEY } });
    if (row && typeof row.valueJson === "string") return row.valueJson;
    return this.write(randomBytes(24).toString("base64url"));
  }
  private async write(t: string) {
    await this.prisma.studioSetting.upsert({ where: { key: KEY }, create: { key: KEY, valueJson: t }, update: { valueJson: t } });
    return t;
  }
  async regenerate(actorId: string, ip?: string) {
    const t = await this.write(randomBytes(24).toString("base64url"));
    await this.audit.log({ actorId, action: "display.regenerate_link", entityType: "display", ip });
    return t;
  }
  async check(given: string) {
    const real = Buffer.from(await this.token()), g = Buffer.from(given ?? "");
    if (real.length !== g.length || !timingSafeEqual(real, g)) throw new NotFoundException({ code: "NOT_FOUND", message: "Display link not valid" });
  }

  // ---- what the screen shows ----
  private async view(personId: string, sessionId: string, notice: ScreenPerson["notice"]): Promise<ScreenPerson | null> {
    const p = await this.prisma.person.findUnique({ where: { id: personId }, include: { staff: true, member: true } });
    if (!p) return null;
    const showNames = (await this.settings.get("display_show_names")) as boolean;
    if (p.staff) return { id: sessionId, role: "staff", tag: p.staff.role === "trainer" ? "TRAINER" : "STAFF", seed: seedOf(personId), look: null, entrance: null, exit: null, effect: null, label: null, name: null, notice: null };
    const c = await this.chars.screenLook(personId);
    return { id: sessionId, role: "member", tag: null, seed: seedOf(personId), look: c?.look ?? null, entrance: c?.entrance ?? null, exit: c?.exit ?? null, effect: c?.effect ?? null, label: c?.label ?? null,
      name: showNames && p.member?.showNameOnScreen ? p.fullName : null, notice };
  }

  /** Everyone inside right now, built from open sessions. The screen rebuilds from this after any gap, with no replays. */
  async snapshot() {
    const [cfg, open] = await Promise.all([
      this.settings.all(),
      this.prisma.attendanceSession.findMany({ where: { status: "open" }, orderBy: { checkInAt: "asc" }, take: 200, select: { id: true, personId: true } }),
    ]);
    const people: ScreenPerson[] = [];
    for (const s of open) { const v = await this.view(s.personId, s.id, null); if (v) people.push(v); }
    return { studioName: cfg.studio_name as string, welcome: (cfg.display_welcome_message as string) || null, people, at: new Date().toISOString() };
  }

  private async exitFor(personId: string): Promise<string | null> {
    return (await this.prisma.character.findUnique({ where: { personId }, select: { exit: true } }))?.exit ?? null;
  }

  /** Live feed: scans and milestones as they happen, in order, plus a ping every 20 seconds so a dead link is noticed. */
  stream(): Observable<ScreenEvent> {
    type In = { kind: "scan"; e: import("../attendance/attendance.events").ScanEvent } | { kind: "milestone"; sessionId: string; key: string };
    const input = merge(
      this.events.scans.pipe(map((e): In => ({ kind: "scan", e }))),
      this.events.milestones.pipe(map((m): In => ({ kind: "milestone", sessionId: m.sessionId, key: m.kind }))),
    );
    // concatMap keeps everything in order: a quick check-out must never overtake the check-in it follows.
    const out = input.pipe(concatMap((i): Observable<ScreenEvent> => {
      if (i.kind === "milestone") return from([{ type: "milestone", id: i.sessionId, kind: i.key } as ScreenEvent]);
      const e = i.e;
      if (e.type === "check_out") return from(this.exitFor(e.personId)).pipe(map((exit) => ({ type: "check_out", id: e.sessionId, exit }) as ScreenEvent));
      return from(this.view(e.personId, e.sessionId, e.notice ? "front_desk" : null)).pipe(filter((v): v is ScreenPerson => !!v), map((person) => ({ type: "check_in", person }) as ScreenEvent));
    }));
    return merge(out, interval(20_000).pipe(map(() => ({ type: "ping" }) as ScreenEvent)));
  }
}
