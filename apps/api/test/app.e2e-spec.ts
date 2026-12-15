import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { defaultPassword as defaultPw } from "@zivon/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { PrismaService } from "../src/prisma/prisma.service";

// Throwaway passwords generated per run, so no credential-looking literals live in the repo.
const rnd = () => `Aa1-${randomBytes(6).toString("hex")}`;
const PW1 = rnd(), PW2 = rnd(), PW3 = rnd();

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";

describe("Phase 1: auth, settings, packages", () => {
  let app: INestApplication, prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const tag = Date.now().toString().slice(-6);
  const phones = { admin: `98${tag}01`, trainer: `98${tag}02`, member: `98${tag}03`, susp: `98${tag}04` };
  const cookiesOf = (res: request.Response) => (res.headers["set-cookie"] as unknown as string[]) ?? [];
  const mk = async (key: keyof typeof phones, kind: "staff" | "member", role?: "admin" | "trainer", extra: object = {}) =>
    prisma.person.create({
      data: {
        kind, fullName: `T ${key}`, phone: phones[key], email: `${key}${tag}@test.local`, ...extra,
        ...(role ? { staff: { create: { role } } } : { member: { create: { memberCode: `ZIV-M-${tag}${key.length}` } } }),
        credential: { create: { passwordHash: await bcrypt.hash(defaultPw(phones[key]), 4), mustChangePassword: true } },
      },
    });
  const login = async (key: keyof typeof phones, password?: string) => {
    const agent = request.agent(app.getHttpServer());
    const res = await agent.post("/api/auth/login").send({ identifier: phones[key], password: password ?? defaultPw(phones[key]) });
    return { agent, res };
  };
  // logs in and completes the forced password change
  const ready = async (key: keyof typeof phones) => {
    const again = await login(key, PW1); // already changed by an earlier test
    if (again.res.status === 200) return again.agent;
    const { agent } = await login(key);
    await agent.post("/api/auth/change-password").send({ currentPassword: defaultPw(phones[key]), newPassword: PW1 }).expect(200);
    return agent;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await mk("admin", "staff", "admin");
    await mk("trainer", "staff", "trainer");
    await mk("member", "member");
    await mk("susp", "member", undefined, { status: "suspended" });
  });
  afterAll(async () => {
    // remove test rows (audit_log is append-only and keeps its entries)
    const ids = (await prisma.person.findMany({ where: { phone: { in: Object.values(phones) } }, select: { id: true } })).map((p) => p.id);
    const by = { personId: { in: ids } };
    await prisma.refreshToken.deleteMany({ where: by });
    await prisma.otpReset.deleteMany({ where: by });
    await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by });
    await prisma.member.deleteMany({ where: by });
    await prisma.person.deleteMany({ where: { id: { in: ids } } });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.package.updateMany({ where: { name: { in: [`Gym ${tag}`, `PT ${tag}`] } }, data: { status: "archived" } });
    await app.close();
  });

  it("rejects wrong password and unknown ids the same way", async () => {
    await http().post("/api/auth/login").send({ identifier: phones.admin, password: "nope" }).expect(401);
    await http().post("/api/auth/login").send({ identifier: "1111111111", password: "nope" }).expect(401);
  });

  it("blocks suspended accounts with ACCOUNT_UNAVAILABLE", async () => {
    const { res } = await login("susp");
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ACCOUNT_UNAVAILABLE");
  });

  it("logs in by phone, email and member code; forces password change", async () => {
    const byPhone = await login("admin");
    expect(byPhone.res.status).toBe(200);
    expect(byPhone.res.body.user).toMatchObject({ role: "ADMIN", mustChangePassword: true });
    expect(cookiesOf(byPhone.res).join(";")).toMatch(/HttpOnly/);
    await http().post("/api/auth/login").send({ identifier: `admin${tag}@test.local`, password: defaultPw(phones.admin) }).expect(200);
    const m = await prisma.member.findFirstOrThrow({ where: { person: { phone: phones.member } } });
    await http().post("/api/auth/login").send({ identifier: m.memberCode.toLowerCase(), password: defaultPw(phones.member) }).expect(200);
    // pending change blocks everything else
    const blocked = await byPhone.agent.get("/api/packages");
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PASSWORD_CHANGE_REQUIRED");
    await byPhone.agent.get("/api/auth/me").expect(200);
  });

  it("changes password, ends old sessions, rotates refresh tokens and detects reuse", async () => {
    const { agent, res } = await login("member");
    const oldRefresh = cookiesOf(res).find((c) => c.startsWith("zivon_rt="))!.split(";")[0];
    await agent.post("/api/auth/change-password").send({ currentPassword: defaultPw(phones.member), newPassword: "short" }).expect(400);
    await agent.post("/api/auth/change-password").send({ currentPassword: defaultPw(phones.member), newPassword: PW1 }).expect(200);
    // old refresh token was revoked by the change
    await http().post("/api/auth/refresh").set("Cookie", oldRefresh).expect(401);
    // new session refreshes, and replaying the used token kills the family
    const login2 = await login("member", PW1);
    expect(login2.res.status).toBe(200);
    const rt1 = cookiesOf(login2.res).find((c) => c.startsWith("zivon_rt="))!.split(";")[0];
    const r = await http().post("/api/auth/refresh").set("Cookie", rt1).expect(200);
    const rt2 = cookiesOf(r).find((c) => c.startsWith("zivon_rt="))!.split(";")[0];
    await http().post("/api/auth/refresh").set("Cookie", rt1).expect(401);
    await http().post("/api/auth/refresh").set("Cookie", rt2).expect(401);
  });

  it("suspension takes effect immediately on live tokens", async () => {
    const agent = await ready("trainer");
    await agent.get("/api/settings").expect(200);
    await prisma.person.update({ where: { phone: phones.trainer }, data: { status: "suspended" } });
    await agent.get("/api/settings").expect(401);
    await prisma.person.update({ where: { phone: phones.trainer }, data: { status: "active" } });
  });

  it("password reset via email OTP", async () => {
    await http().post("/api/auth/forgot").send({ identifier: "9999999999" }).expect(202); // unknown id looks identical
    await http().post("/api/auth/forgot").send({ identifier: phones.member }).expect(202);
    const mail = await prisma.emailOutbox.findFirstOrThrow({ where: { to: `member${tag}@test.local` }, orderBy: { createdAt: "desc" } });
    const code = (mail.payloadJson as { code: string }).code;
    await http().post("/api/auth/reset").send({ identifier: phones.member, code: code === "000000" ? "111111" : "000000", newPassword: PW2 }).expect(400);
    await http().post("/api/auth/reset").send({ identifier: phones.member, code, newPassword: PW2 }).expect(200);
    await http().post("/api/auth/reset").send({ identifier: phones.member, code, newPassword: PW3 }).expect(400); // single use
    expect((await login("member", PW2)).res.status).toBe(200);
  });

  describe("settings and packages", () => {
    let admin: request.Agent, trainer: request.Agent, member: request.Agent;
    beforeAll(async () => {
      admin = await ready("admin"); trainer = await ready("trainer");
      member = (await login("member", PW2)).agent;
    });

    it("settings: defaults, admin-only writes, validation, audit", async () => {
      const s = await admin.get("/api/settings").expect(200);
      expect(s.body.gst_rate_default_bp).toBe(1800);
      await trainer.get("/api/settings").expect(200);
      await trainer.put("/api/settings").send({ capacity: 10 }).expect(403);
      await member.get("/api/settings").expect(403);
      await admin.put("/api/settings").send({ gst_rate_default_bp: 99999 }).expect(400);
      await admin.put("/api/settings").send({ nonsense: 1 }).expect(400);
      await admin.put("/api/settings").send({ gstin: "bad" }).expect(400);
      const r = await admin.put("/api/settings").send({ capacity: 55, gstin: "27ABCDE1234F1Z5" }).expect(200);
      expect(r.body.capacity).toBe(55);
      expect(await prisma.auditLog.count({ where: { action: "settings.update" } })).toBeGreaterThan(0);
      await admin.put("/api/settings").send({ capacity: 40 }).expect(200);
    });

    it("holidays: add, reject duplicate, remove only future", async () => {
      const future = new Date(Date.now() + 400 * 86400_000).toISOString().slice(0, 10);
      const h = await admin.post("/api/holidays").send({ date: future, name: "Test day" }).expect(201);
      await admin.post("/api/holidays").send({ date: future, name: "Again" }).expect(400);
      await trainer.post("/api/holidays").send({ date: "2031-01-01", name: "x" }).expect(403);
      await admin.delete(`/api/holidays/${h.body.id}`).expect(200);
      const old = new Date("2020-01-01T00:00:00Z");
      const past = await prisma.studioHoliday.upsert({ where: { date: old }, create: { date: old, name: "Old" }, update: {} });
      await admin.delete(`/api/holidays/${past.id}`).expect(400);
      await prisma.studioHoliday.delete({ where: { id: past.id } });
    });

    it("packages: generic time/session rules, permissions, rules editor", async () => {
      const name = `Gym ${tag}`;
      await admin.post("/api/packages").send({ name, pricePaise: 150000 }).expect(400); // needs duration or sessions
      await admin.post("/api/packages").send({ name, pricePaise: 150000, durationDays: 30, consumesSessionOnVisit: true }).expect(400);
      const gym = await admin.post("/api/packages").send({ name, pricePaise: 150000, durationDays: 30 }).expect(201);
      await admin.post("/api/packages").send({ name: name.toUpperCase(), pricePaise: 1, durationDays: 1 }).expect(409);
      const pt = await admin.post("/api/packages").send({
        name: `PT ${tag}`, category: "pt", pricePaise: 600000, sessionCount: 12, consumesSessionOnVisit: true, requiresTrainer: true, gstRateBp: 1200,
      }).expect(201);
      expect(pt.body).toMatchObject({ sessionCount: 12, requiresTrainer: true, gstRateBp: 1200 });

      await trainer.post("/api/packages").send({ name: "x", pricePaise: 1, durationDays: 1 }).expect(403);
      expect((await trainer.get("/api/packages")).body.length).toBeGreaterThanOrEqual(2);
      await trainer.get(`/api/packages/${gym.body.id}`).expect(200);

      const upd = await admin.patch(`/api/packages/${gym.body.id}`).send({ pricePaise: 160000 }).expect(200);
      expect(upd.body.pricePaise).toBe(160000);
      await admin.patch(`/api/packages/${gym.body.id}`).send({ durationDays: null }).expect(400);

      const rule = await admin.post(`/api/packages/${pt.body.id}/rules`).send({ ruleType: "requires", otherPackageId: gym.body.id }).expect(201);
      await admin.post(`/api/packages/${pt.body.id}/rules`).send({ ruleType: "requires", otherPackageId: gym.body.id }).expect(409);
      await admin.post(`/api/packages/${pt.body.id}/rules`).send({ ruleType: "requires", otherPackageId: pt.body.id }).expect(400);
      const detail = await admin.get(`/api/packages/${pt.body.id}`).expect(200);
      expect(detail.body.rules).toHaveLength(1);
      await admin.delete(`/api/packages/${pt.body.id}/rules/${rule.body.id}`).expect(200);

      // archive hides from members, keeps for admin
      await admin.patch(`/api/packages/${pt.body.id}`).send({ status: "archived" }).expect(200);
      const mine = await member.get("/api/packages").expect(200);
      expect(mine.body.find((p: { id: string }) => p.id === pt.body.id)).toBeUndefined();
      expect(mine.body.find((p: { id: string }) => p.id === gym.body.id)).toBeDefined();
    });
  });
});
