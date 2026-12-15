import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { addDays, isoDate, todayIst } from "../src/common/billing";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 3: attendance", () => {
  let app: INestApplication, prisma: PrismaService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `96${tag}${String(n).padStart(2, "0")}`;
  const dev = (n: number) => `D${tag}${n}`;
  const SN = `TESTSN${tag}`;
  const today = isoDate(todayIst());
  const yesterday = isoDate(addDays(todayIst(), -1));
  let admin: request.Agent, trainer: request.Agent, trainerId: string;
  let savedSettings: Record<string, unknown>;
  const ids: string[] = [];

  const staff = async (key: string, role: "admin" | "trainer", n: number, deviceUserId?: string) => {
    const p = await prisma.person.create({
      data: { kind: "staff", fullName: `S ${key}`, phone: ph(n), email: `${key}${tag}@test.local`, staff: { create: { role, deviceUserId } },
        credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } },
    });
    ids.push(p.id);
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { agent, id: p.id };
  };
  const member = async (n: number) => {
    const r = await admin.post("/api/people/members").send({ fullName: `M ${n}`, phone: ph(n), dob: "1990-01-01", biometricConsent: true, deviceUserId: dev(n) }).expect(201);
    ids.push(r.body.id);
    return r.body.id as string;
  };
  const sell = async (personId: string, body: object, startDate = today) => {
    const r = await admin.post("/api/subscriptions").send({ personId, startDate, complimentary: true, ...body }).expect(201);
    return r.body;
  };
  const gym = (personId: string, startDate?: string) => sell(personId, { custom: { name: `Gym ${tag}`, pricePaise: 1000, durationDays: 60 } }, startDate);
  const scan = (n: number, time: string, date = today, verify = "1") =>
    request(app.getHttpServer()).post(`/iclock/cdata?SN=${SN}&table=ATTLOG&Stamp=1`).set("Content-Type", "text/plain").send(`${dev(n)}\t${date} ${time}\t0\t${verify}\t0\t\n`);
  const resultOf = async (n: number, time: string, date = today) => {
    const raw = await prisma.rawScanEvent.findFirstOrThrow({ where: { deviceUserId: dev(n), rawPayload: { contains: `${date} ${time}` } } });
    return raw.processResult;
  };
  const sessionsOf = (personId: string) => prisma.attendanceSession.findMany({ where: { personId }, orderBy: { checkInAt: "asc" } });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    ({ agent: admin } = await staff("adm", "admin", 1));
    ({ agent: trainer, id: trainerId } = await staff("trn", "trainer", 2));
    savedSettings = (await admin.get("/api/settings")).body;
    const open = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, { open: "05:00", close: "23:00" }]));
    await admin.put("/api/settings").send({ opening_hours: open, max_session_minutes: 150, scan_cooldown_seconds: 120, device_utc_offset_minutes: 330 }).expect(200);
    await admin.post("/api/devices").send({ serialNumber: SN, name: "Test device" }).expect(201);
  });

  afterAll(async () => {
    const people = await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `96${tag}` } }] }, select: { id: true } });
    const pid = people.map((p) => p.id);
    const subs = (await prisma.subscription.findMany({ where: { personId: { in: pid } }, select: { id: true } })).map((s) => s.id);
    await prisma.sessionUse.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.attendanceSession.deleteMany({ where: { personId: { in: pid } } });
    await prisma.rawScanEvent.deleteMany({ where: { device: { serialNumber: SN } } });
    await prisma.device.deleteMany({ where: { serialNumber: SN } });
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.subscription.deleteMany({ where: { id: { in: subs } } });
    const by = { personId: { in: pid } };
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.otpReset.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    await prisma.package.deleteMany({ where: { name: `Gym ${tag}`, subscriptions: { none: {} } } });
    await prisma.package.deleteMany({ where: { name: { endsWith: ` ${tag}` }, isCustom: true, subscriptions: { none: {} } } });
    await prisma.studioSetting.deleteMany({ where: { key: { in: ["opening_hours", "max_session_minutes", "scan_cooldown_seconds", "device_utc_offset_minutes"] } } });
    const keep = ["opening_hours", "max_session_minutes", "scan_cooldown_seconds", "device_utc_offset_minutes"];
    for (const k of keep) await prisma.studioSetting.upsert({ where: { key: k }, create: { key: k, valueJson: savedSettings[k] as never }, update: { valueJson: savedSettings[k] as never } });
    const counters = await prisma.counter.findUnique({ where: { key: "member" } });
    void counters;
    await app.close();
  });

  it("only whitelisted devices can talk to the server", async () => {
    await request(app.getHttpServer()).get("/iclock/cdata?SN=NOPE&options=all").expect(404);
    await request(app.getHttpServer()).post("/iclock/cdata?SN=NOPE&table=ATTLOG").set("Content-Type", "text/plain").send("1\t2026-01-01 07:00:00\t0\t1\n").expect(404);
    const hello = await request(app.getHttpServer()).get(`/iclock/cdata?SN=${SN}&options=all&pushver=2.4`).expect(200);
    expect(hello.text).toContain("Realtime=1");
    await request(app.getHttpServer()).get(`/iclock/getrequest?SN=${SN}`).expect(200).then((r) => expect(r.text).toBe("OK"));
    expect((await prisma.device.findUniqueOrThrow({ where: { serialNumber: SN } })).lastSeenAt).not.toBeNull();
    await admin.patch(`/api/devices/${(await prisma.device.findUniqueOrThrow({ where: { serialNumber: SN } })).id}`).send({ active: false }).expect(200);
    await request(app.getHttpServer()).get(`/iclock/getrequest?SN=${SN}`).expect(404);
    await admin.patch(`/api/devices/${(await prisma.device.findUniqueOrThrow({ where: { serialNumber: SN } })).id}`).send({ active: true }).expect(200);
    await trainer.get("/api/devices").expect(403);
  });

  it("check-in, cooldown, check-out, repeat visit and duplicate delivery", async () => {
    const m = await member(3);
    await gym(m);
    await scan(3, "07:00:00").expect(200).then((r) => expect(r.text).toBe("OK"));
    expect(await resultOf(3, "07:00:00")).toBe("checked_in");
    let [s] = await sessionsOf(m);
    expect(s).toMatchObject({ status: "open", isFirstOfDay: true, rewardEligible: true, flags: [], source: "scan" });
    expect(s.checkInAt.toISOString()).toBe(`${today}T01:30:00.000Z`); // 07:00 IST
    await scan(3, "07:00:00"); // the device re-sends the same line
    expect(await prisma.rawScanEvent.count({ where: { deviceUserId: dev(3) } })).toBe(1);
    await scan(3, "07:01:00");
    expect(await resultOf(3, "07:01:00")).toBe("ignored_cooldown");
    await scan(3, "08:00:00", today, "15"); // face
    expect(await resultOf(3, "08:00:00")).toBe("checked_out");
    expect((await prisma.rawScanEvent.findFirstOrThrow({ where: { deviceUserId: dev(3), rawPayload: { contains: "08:00:00" } } })).verifyType).toBe("face");
    [s] = await sessionsOf(m);
    expect(s).toMatchObject({ status: "closed", closeSource: "scan" });
    await scan(3, "09:30:00");
    const all = await sessionsOf(m);
    expect(all).toHaveLength(2);
    expect(all[1].isFirstOfDay).toBe(false);
    expect(all[1].rewardEligible).toBe(false);
  });

  it("forgotten check-out is auto-closed and the next scan is a fresh check-in", async () => {
    const m = await member(4);
    await gym(m);
    await scan(4, "06:00:00");
    await scan(4, "10:00:00"); // 4 hours later, past the 2.5 h limit
    expect(await resultOf(4, "10:00:00")).toBe("autoclosed_checked_in");
    const [a, b] = await sessionsOf(m);
    expect(a).toMatchObject({ status: "closed", closeSource: "system_autoclose" });
    expect(a.checkOutAt!.getTime() - a.checkInAt.getTime()).toBe(150 * 60_000);
    expect(b.status).toBe("open");
  });

  it("flags scans with no membership, suspended accounts and off-hours; staff go to staff attendance", async () => {
    const none = await member(5);
    await scan(5, "07:00:00");
    expect((await sessionsOf(none))[0]).toMatchObject({ flags: ["no_membership"], rewardEligible: false });

    const susp = await member(6);
    await gym(susp);
    await admin.post(`/api/people/${susp}/status`).send({ status: "suspended", reason: "dues pending" }).expect(200);
    await scan(6, "07:00:00");
    expect((await sessionsOf(susp))[0].flags).toEqual(["suspended"]);

    const late = await member(7);
    await gym(late);
    await scan(7, "03:00:00"); // before opening at 05:00
    expect((await sessionsOf(late))[0]).toMatchObject({ flags: ["off_hours"], rewardEligible: true });

    // staff: no flags, listed as staff, not counted in occupancy
    const sp = await prisma.staff.update({ where: { personId: trainerId }, data: { deviceUserId: dev(8) } });
    expect(sp.deviceUserId).toBe(dev(8));
    // a recent scan, because "inside now" excludes visits older than the auto-close limit
    const recent = new Date(Date.now() - 5 * 60_000 + 330 * 60_000).toISOString();
    await scan(8, recent.slice(11, 19), recent.slice(0, 10));
    const live = (await admin.get("/api/attendance/live").expect(200)).body;
    expect(live.staff.some((x: { personId: string }) => x.personId === trainerId)).toBe(true);
    expect(live.members.some((x: { personId: string }) => x.personId === trainerId)).toBe(false);
    expect((await sessionsOf(trainerId))[0].flags).toEqual([]);

    const flagged = (await admin.get("/api/attendance/flagged").expect(200)).body;
    const mine = flagged.find((x: { personId: string }) => x.personId === none);
    expect(mine).toBeDefined();
    await trainer.post(`/api/attendance/sessions/${mine.id}/review`).send({}).expect(403);
    await admin.post(`/api/attendance/sessions/${mine.id}/review`).send({ note: "bought later" }).expect(200);
    expect((await admin.get("/api/attendance/flagged")).body.some((x: { id: string }) => x.id === mine.id)).toBe(false);

    await scan(99, "07:00:00");
    expect(await resultOf(99, "07:00:00")).toBe("unknown_user");
  });

  it("deducts one session per day from session memberships, blocks a second manual one, and gives it back on void", async () => {
    const m = await member(9);
    await gym(m);
    const pt = await sell(m, { custom: { name: `PT ${tag}`, pricePaise: 5000, sessionCount: 2, consumesSessionOnVisit: true, requiresTrainer: true }, trainerId });
    await scan(9, "07:00:00");
    await scan(9, "09:30:00"); // second visit same day, after a check-out
    await scan(9, "11:30:00");
    let sub = (await admin.get(`/api/subscriptions/${pt.id}`)).body;
    expect(sub.sessionsUsed).toBe(1); // one per day
    expect(sub.sessionUses[0].source).toBe("scan");
    await trainer.post(`/api/attendance/subscriptions/${pt.id}/use-session`).expect(409); // scan already deducted today

    // voiding the first visit returns the session; the day's next visit takes over the deduction
    const sessions = await sessionsOf(m);
    const impact = (await admin.get(`/api/attendance/sessions/${sessions[0].id}/impact`).expect(200)).body;
    expect(impact.sessionsReturned).toHaveLength(1);
    await trainer.post(`/api/attendance/sessions/${sessions[0].id}/void`).send({ reason: "wrong person" }).expect(403);
    await admin.post(`/api/attendance/sessions/${sessions[0].id}/void`).send({ reason: "wrong person" }).expect(200);
    sub = (await admin.get(`/api/subscriptions/${pt.id}`)).body;
    expect(sub.sessionsUsed).toBe(1);
    expect(sub.sessionUses[0].attendanceSessionId).toBe(sessions[1].id);
    expect((await sessionsOf(m))[1].isFirstOfDay).toBe(true);

    // void everything that day: the session goes back
    for (const s of (await sessionsOf(m)).filter((x) => x.status !== "voided"))
      await admin.post(`/api/attendance/sessions/${s.id}/void`).send({ reason: "test" }).expect(200);
    expect((await admin.get(`/api/subscriptions/${pt.id}`)).body.sessionsUsed).toBe(0);
  });

  it("trainer deducts manually for own client, once a day; membership is used up and reopened", async () => {
    const m = await member(10);
    const pt = await sell(m, { custom: { name: `PT1 ${tag}`, pricePaise: 5000, sessionCount: 1, requiresTrainer: true }, trainerId });
    const other = await staff("trn2", "trainer", 11);
    await other.agent.post(`/api/attendance/subscriptions/${pt.id}/use-session`).expect(403);
    const used = (await trainer.post(`/api/attendance/subscriptions/${pt.id}/use-session`).expect(201)).body;
    expect((await admin.get(`/api/subscriptions/${pt.id}`)).body.status).toBe("exhausted");
    await trainer.post(`/api/attendance/subscriptions/${pt.id}/use-session`).expect(400); // nothing left
    await trainer.post(`/api/attendance/session-uses/${used.id}/void`).send({ reason: "oops" }).expect(403);
    await admin.post(`/api/attendance/session-uses/${used.id}/void`).send({ reason: "marked by mistake" }).expect(200);
    const back = (await admin.get(`/api/subscriptions/${pt.id}`)).body;
    expect(back.status).toBe("active");
    expect(back.sessionsUsed).toBe(0);
  });

  it("admin corrections: manual visit, overlap check, edit, void, and reasons are required", async () => {
    const m = await member(12);
    await gym(m, isoDate(addDays(todayIst(), -3)));
    const body = { personId: m, checkInAt: `${yesterday}T03:00:00.000Z`, checkOutAt: `${yesterday}T04:30:00.000Z`, reason: "forgot to scan" };
    await trainer.post("/api/attendance/sessions").send(body).expect(403);
    await admin.post("/api/attendance/sessions").send({ ...body, reason: "" }).expect(400);
    const s = (await admin.post("/api/attendance/sessions").send(body).expect(201)).body;
    expect(s).toMatchObject({ source: "manual", status: "closed", closeSource: "manual" });
    expect((await sessionsOf(m))[0]).toMatchObject({ isFirstOfDay: true, rewardEligible: true });
    await admin.post("/api/attendance/sessions").send({ ...body, checkInAt: `${yesterday}T04:00:00.000Z`, checkOutAt: `${yesterday}T05:00:00.000Z` }).expect(409);
    const edited = (await admin.patch(`/api/attendance/sessions/${s.id}`).send({ checkOutAt: `${yesterday}T05:00:00.000Z`, reason: "left later" }).expect(200)).body;
    expect(edited.checkOutAt).toBe(`${yesterday}T05:00:00.000Z`);
    await admin.patch(`/api/attendance/sessions/${s.id}`).send({ checkInAt: `${today}T03:00:00.000Z`, reason: "move" }).expect(400); // other day
    await admin.post(`/api/attendance/sessions/${s.id}/void`).send({ reason: "duplicate" }).expect(200);
    expect((await prisma.auditLog.count({ where: { entityId: s.id, action: { startsWith: "attendance." } } }))).toBe(3);
    await admin.post(`/api/attendance/sessions/${s.id}/void`).send({ reason: "again" }).expect(400);
  });

  it("dashboards: admin overview, trainer clients, permissions", async () => {
    const d = (await admin.get("/api/dashboard").expect(200)).body;
    expect(d).toEqual(expect.objectContaining({ occupancy: expect.any(Number), todaysVisitors: expect.any(Number), flaggedCount: expect.any(Number) }));
    expect(d.memberships.active).toBeGreaterThan(0);
    expect(d.revenue).toEqual({ todayPaise: expect.any(Number), monthPaise: expect.any(Number) });
    await trainer.get("/api/dashboard").expect(403);
    const t = (await trainer.get("/api/dashboard/trainer").expect(200)).body;
    expect(t.length).toBeGreaterThan(0);
    expect(t[0]).toEqual(expect.objectContaining({ name: expect.any(String), sessionsLeft: expect.anything() }));
    const feed = (await admin.get("/api/attendance/feed?limit=5").expect(200)).body;
    expect(feed.length).toBeGreaterThan(0);
  });
});
