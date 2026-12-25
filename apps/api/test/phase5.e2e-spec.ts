import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { todayIst } from "../src/common/billing";
import { AttendanceEvents } from "../src/attendance/attendance.events";
import { DisplayService, ScreenEvent } from "../src/display/display.service";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 5: virtual gym display feed", () => {
  let app: INestApplication, prisma: PrismaService, events: AttendanceEvents, svc: DisplayService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `94${tag}${String(n).padStart(2, "0")}`;
  const ids: string[] = [];
  let admin: request.Agent, trainer: request.Agent, savedToken: unknown, savedShow: unknown;

  const person = async (key: string, n: number, kind: "staff" | "member", extra: object = {}) => {
    const p = await prisma.person.create({
      data: { kind, fullName: `Name ${key} ${tag}`, phone: ph(n), email: `${key}${tag}@test.local`, ...extra,
        credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } },
    });
    ids.push(p.id);
    return p;
  };
  const login = async (n: number) => { const a = request.agent(app.getHttpServer()); await a.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200); return a; };
  const sessionFor = (personId: string) => prisma.attendanceSession.create({ data: { personId, checkInAt: new Date(), source: "scan", day: todayIst(), status: "open" } });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
    prisma = app.get(PrismaService); events = app.get(AttendanceEvents); svc = app.get(DisplayService);
    savedToken = (await prisma.studioSetting.findUnique({ where: { key: "display_token" } }))?.valueJson;
    savedShow = (await prisma.studioSetting.findUnique({ where: { key: "display_show_names" } }))?.valueJson;
    await person("adm", 1, "staff", { staff: { create: { role: "admin" } } });
    await person("trn", 2, "staff", { staff: { create: { role: "trainer" } } });
    admin = await login(1); trainer = await login(2);
  });

  afterAll(async () => {
    const pid = ids;
    await prisma.attendanceSession.deleteMany({ where: { personId: { in: pid } } });
    const by = { personId: { in: pid } };
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    for (const [key, v] of [["display_token", savedToken], ["display_show_names", savedShow]] as const) {
      if (v === undefined) await prisma.studioSetting.deleteMany({ where: { key } });
      else await prisma.studioSetting.update({ where: { key }, data: { valueJson: v as never } });
    }
    await app.close();
  });

  it("only admins see or change the link; a regenerated link switches the old one off", async () => {
    await trainer.get("/api/display/link").expect(403);
    await request(app.getHttpServer()).get("/api/display/link").expect(401);
    const { token } = (await admin.get("/api/display/link").expect(200)).body;
    expect(token.length).toBeGreaterThanOrEqual(30);
    expect((await admin.get("/api/display/link").expect(200)).body.token).toBe(token); // stable until regenerated
    await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(200);
    await request(app.getHttpServer()).get(`/api/display/wrong-${token}/snapshot`).expect(404);
    await request(app.getHttpServer()).get("/api/display/x/snapshot").expect(404);
    await trainer.post("/api/display/link/regenerate").expect(403);
    const next = (await admin.post("/api/display/link/regenerate").expect(201)).body.token;
    expect(next).not.toBe(token);
    await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(404);
    await request(app.getHttpServer()).get(`/api/display/${next}/snapshot`).expect(200);
    expect(await prisma.auditLog.count({ where: { action: "display.regenerate_link" } })).toBeGreaterThan(0);
  });

  it("the snapshot lists who is inside with no private details; names only if the member opted in", async () => {
    const hidden = await person("hid", 3, "member", { member: { create: { memberCode: `T-${tag}-3`, showNameOnScreen: false } } });
    const shown = await person("shw", 4, "member", { member: { create: { memberCode: `T-${tag}-4`, showNameOnScreen: true } } });
    const staffP = await prisma.person.findUniqueOrThrow({ where: { phone: ph(2) } });
    for (const p of [hidden, shown, staffP]) await sessionFor(p.id);
    await prisma.studioSetting.upsert({ where: { key: "display_show_names" }, create: { key: "display_show_names", valueJson: true }, update: { valueJson: true } });
    const { token } = (await admin.get("/api/display/link").expect(200)).body;
    const snap = (await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(200)).body;
    const mine = snap.people.filter((x: any) => [hidden.id, shown.id, staffP.id].every(Boolean) && x.role);
    const named = snap.people.find((x: any) => x.name === shown.fullName);
    expect(named).toMatchObject({ role: "member", notice: null });
    expect(snap.people.some((x: any) => x.name === hidden.fullName)).toBe(false);
    const staff = snap.people.find((x: any) => x.role === "staff" && x.tag === "TRAINER");
    expect(staff).toBeTruthy();
    const text = JSON.stringify(snap);
    for (const secret of [hidden.phone, hidden.email!, hidden.id, shown.id, staffP.id, `T-${tag}-3`]) expect(text).not.toContain(secret);
    expect(mine.length).toBeGreaterThanOrEqual(3);
    expect(typeof named.seed).toBe("number");
    // The studio-wide switch hides every name.
    await prisma.studioSetting.update({ where: { key: "display_show_names" }, data: { valueJson: false } });
    const snap2 = (await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(200)).body;
    expect(snap2.people.some((x: any) => x.name)).toBe(false);
    // Closed sessions leave the picture.
    await prisma.attendanceSession.updateMany({ where: { personId: shown.id }, data: { status: "closed", checkOutAt: new Date() } });
    const snap3 = (await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(200)).body;
    expect(snap3.people.length).toBe(snap2.people.length - 1);
  });

  it("scans reach the live feed as check-in and check-out with only a discreet notice", async () => {
    const m = await person("liv", 5, "member", { member: { create: { memberCode: `T-${tag}-5`, showNameOnScreen: false } } });
    const got: ScreenEvent[] = [];
    const sub = svc.stream().subscribe((e) => got.push(e));
    const base = { sessionId: "11111111-1111-4111-8111-111111111111", personId: m.id, name: m.fullName, isStaff: false, at: new Date() };
    events.scans.next({ ...base, type: "check_in", notice: "suspended" });
    events.scans.next({ ...base, type: "check_out", notice: null });
    await new Promise((r) => setTimeout(r, 400));
    sub.unsubscribe();
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ type: "check_in", person: { id: base.sessionId, role: "member", notice: "front_desk", name: null } });
    expect(JSON.stringify(got[0])).not.toContain(m.fullName);
    expect(got[1]).toEqual({ type: "check_out", id: base.sessionId, exit: null });
  });
});
