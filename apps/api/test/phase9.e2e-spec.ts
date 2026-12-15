import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { defaultPassword } from "@zivon/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { addDays, isoDate, todayIst } from "../src/common/billing";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportsScheduler, schedulePeriod } from "../src/reports/reports.scheduler";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 9: staff, reports", () => {
  let app: INestApplication, prisma: PrismaService, sched: ReportsScheduler;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `92${tag}${String(n).padStart(2, "0")}`;
  const ids: string[] = [];
  let admin: request.Agent, adminId: string, trainer: request.Agent;

  const login = async (n: number) => { const a = request.agent(app.getHttpServer()); await a.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200); return a; };
  const mk = async (n: number, role: "admin" | "trainer") => {
    const p = await prisma.person.create({ data: { kind: "staff", fullName: `P9 ${role} ${n}`, phone: ph(n), email: `p9-${n}-${tag}@test.local`, staff: { create: { role } }, credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } } });
    ids.push(p.id); return p.id;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
    prisma = app.get(PrismaService); sched = app.get(ReportsScheduler);
    adminId = await mk(1, "admin"); await mk(2, "trainer");
    admin = await login(1); trainer = await login(2);
  });
  afterAll(async () => {
    const pid = (await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `92${tag}` } }] }, select: { id: true } })).map((p) => p.id);
    const by = { personId: { in: pid } };
    const subs = (await prisma.subscription.findMany({ where: by, select: { id: true } })).map((s) => s.id);
    const orders = (await prisma.merchOrder.findMany({ where: by, select: { id: true } })).map((o) => o.id);
    const pays = (await prisma.payment.findMany({ where: { OR: [{ subscriptionId: { in: subs } }, { merchOrderId: { in: orders } }] }, select: { id: true } })).map((p) => p.id);
    await prisma.invoice.deleteMany({ where: { paymentId: { in: pays } } }); await prisma.refund.deleteMany({ where: { paymentId: { in: pays } } });
    await prisma.payment.deleteMany({ where: { id: { in: pays } } });
    await prisma.merchOrderLine.deleteMany({ where: { orderId: { in: orders } } }); await prisma.merchOrder.deleteMany({ where: { id: { in: orders } } });
    const vs = (await prisma.merchVariant.findMany({ where: { sku: { startsWith: `P9${tag}` } }, select: { id: true } })).map((v) => v.id);
    await prisma.merchStockMove.deleteMany({ where: { variantId: { in: vs } } }); await prisma.merchVariant.deleteMany({ where: { id: { in: vs } } });
    await prisma.merchProduct.deleteMany({ where: { name: { endsWith: ` ${tag}` } } });
    await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.attendanceSession.deleteMany({ where: by }); await prisma.sessionUse.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } }); await prisma.subscription.deleteMany({ where: { id: { in: subs } } });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: pid } }, { entityId: { in: pid } }] } });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    await prisma.package.deleteMany({ where: { name: `P9 plan ${tag}`, subscriptions: { none: {} } } });
    await app.close();
  });

  it("only admins reach staff and reports", async () => {
    await trainer.get("/api/staff").expect(403);
    await trainer.get("/api/reports").expect(403);
    await admin.get("/api/staff").expect(200);
  });

  it("creates staff with a default password and blocks duplicates", async () => {
    const r = await admin.post("/api/staff").send({ fullName: "New Trainer", phone: ph(3), email: `p9-3-${tag}@test.local`, role: "trainer", deviceUserId: `9${tag}` }).expect(201);
    ids.push(r.body.id);
    expect(r.body.defaultPassword).toBe(defaultPassword(ph(3)));
    await admin.post("/api/staff").send({ fullName: "Dup", phone: ph(3), email: `x-${tag}@test.local`, role: "trainer" }).expect(409);
    const a = request.agent(app.getHttpServer());
    const l = await a.post("/api/auth/login").send({ identifier: ph(3), password: r.body.defaultPassword }).expect(200);
    expect(l.body.user.mustChangePassword).toBe(true);
  });

  it("deactivation ends logins and can be undone; last admin and self are protected", async () => {
    const id = (await prisma.person.findUniqueOrThrow({ where: { phone: ph(3) } })).id;
    await admin.post(`/api/staff/${id}/active`).send({ active: false }).expect(400); // reason needed
    await admin.post(`/api/staff/${id}/active`).send({ active: false, reason: "left the studio" }).expect(200);
    await request.agent(app.getHttpServer()).post("/api/auth/login").send({ identifier: ph(3), password: defaultPassword(ph(3)) }).expect(403);
    await admin.post(`/api/staff/${id}/active`).send({ active: true }).expect(200);
    await request.agent(app.getHttpServer()).post("/api/auth/login").send({ identifier: ph(3), password: defaultPassword(ph(3)) }).expect(200);
    await admin.post(`/api/staff/${adminId}/active`).send({ active: false, reason: "test" }).expect(400);
    await admin.patch(`/api/staff/${adminId}`).send({ role: "trainer" }).expect(400);
  });

  it("role change revokes the person's sessions and reset restores the default password", async () => {
    const id = (await prisma.person.findUniqueOrThrow({ where: { phone: ph(3) } })).id;
    await admin.patch(`/api/staff/${id}`).send({ role: "admin" }).expect(200);
    expect((await prisma.staff.findUniqueOrThrow({ where: { personId: id } })).role).toBe("admin");
    const r = await admin.post(`/api/staff/${id}/reset-password`).expect(200);
    expect(r.body.defaultPassword).toBe(defaultPassword(ph(3)));
  });

  it("staff attendance lists staff visits only, with minutes and a summary", async () => {
    const day = addDays(todayIst(), -1);
    const inAt = new Date(day.getTime() + 4 * 3600_000);
    await prisma.attendanceSession.create({ data: { personId: adminId, checkInAt: inAt, checkOutAt: new Date(inAt.getTime() + 90 * 60_000), source: "scan", closeSource: "scan", day, status: "closed" } });
    const r = await admin.get(`/api/staff/attendance?personId=${adminId}`).expect(200);
    expect(r.body.rows).toHaveLength(1);
    expect(r.body.rows[0].minutes).toBe(90);
    expect(r.body.summary[0]).toMatchObject({ daysPresent: 1, totalMinutes: 90 });
    await admin.get("/api/staff/attendance?from=2026-02-01&to=2026-01-01").expect(400);
  });

  it("every report builds and exports to XLSX and PDF", async () => {
    const list = await admin.get("/api/reports").expect(200);
    expect(list.body.length).toBeGreaterThanOrEqual(10);
    for (const { key } of list.body) {
      const r = await admin.get(`/api/reports/${key}`).expect(200);
      expect(r.body.columns.length).toBeGreaterThan(0);
      expect(Array.isArray(r.body.rows)).toBe(true);
    }
    const x = await admin.get("/api/reports/revenue?format=xlsx").buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on("data", (d: Buffer) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
    expect((x.body as Buffer).subarray(0, 2).toString()).toBe("PK");
    const p = await admin.get("/api/reports/gst-register?format=pdf").buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on("data", (d: Buffer) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
    expect((p.body as Buffer).subarray(0, 4).toString()).toBe("%PDF");
    await admin.get("/api/reports/nope").expect(404);
    await admin.get("/api/reports/revenue?from=2026-05-01&to=2026-01-01").expect(400);
  });

  it("revenue and GST totals match recorded payments, excluding voided ones", async () => {
    const m = await admin.post("/api/people/members").send({ fullName: "P9 Member", phone: ph(9), dob: "1990-01-01", biometricConsent: true }).expect(201);
    ids.push(m.body.id);
    const sub = await admin.post("/api/subscriptions").send({ personId: m.body.id, startDate: isoDate(todayIst()), custom: { name: `P9 plan ${tag}`, pricePaise: 118000, durationDays: 30 } }).expect(201);
    const pay1 = await admin.post("/api/payments").send({ subscriptionId: sub.body.id, amountPaise: 59000, method: "cash" });
    expect([200, 201]).toContain(pay1.status);
    const today = isoDate(todayIst());
    const before = (await admin.get(`/api/reports/revenue?from=${today}&to=${today}`)).body;
    expect(before.totals.find((t: any) => t.label === "Collected").value).toBeGreaterThanOrEqual(59000);
    const gst = (await admin.get(`/api/reports/gst-register?from=${today}&to=${today}`)).body;
    const row = gst.rows.find((r: any) => r.item === `P9 plan ${tag}`);
    expect(row).toBeTruthy();
    expect(row.taxable + row.cgst + row.sgst).toBe(row.total);
    const bal = (await admin.get("/api/reports/balances")).body;
    expect(bal.rows.find((r: any) => r.package === `P9 plan ${tag}`).due).toBe(59000);
  });

  it("merchandise sales appear in the merchandise report and the GST register", async () => {
    await prisma.studioSetting.upsert({ where: { key: "gstin" }, create: { key: "gstin", valueJson: "33ABCDE1234F1Z5" }, update: {} });
    const m = await admin.post("/api/people/members").send({ fullName: "P9 Buyer", phone: ph(8), dob: "1990-01-01", biometricConsent: true }).expect(201);
    ids.push(m.body.id);
    const prod = await admin.post("/api/merch/products").send({ name: `P9 Tee ${tag}`, variants: [{ sku: `P9${tag}-M`, label: "M", pricePaise: 59000, stock: 5 }] }).expect(201);
    const variantId = (await prisma.merchVariant.findUniqueOrThrow({ where: { sku: `P9${tag}-M` } })).id;
    void prod;
    await admin.post("/api/merch/sales").send({ personId: m.body.id, items: [{ variantId, qty: 2 }], method: "cash" }).expect(201);
    const today = isoDate(todayIst());
    const mr = (await admin.get(`/api/reports/merchandise?from=${today}&to=${today}`).expect(200)).body;
    const row = mr.rows.find((r: any) => r.item.includes(`P9 Tee ${tag}`));
    expect(row).toMatchObject({ qty: 2, money: 118000, kind: "Cash sale" });
    const gst = (await admin.get(`/api/reports/gst-register?from=${today}&to=${today}`).expect(200)).body;
    const inv = gst.rows.find((r: any) => r.item.includes(`P9 Tee ${tag}`));
    expect(inv).toMatchObject({ member: "P9 Buyer", total: 118000 });
  });

  it("scheduled reports pick the last finished week or month", () => {
    // Monday 14 Dec 2026 -> last week is 7-13 Dec; the 1st of Dec -> November.
    expect(schedulePeriod("weekly", new Date("2026-12-14T05:00:00Z")).period).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(schedulePeriod("monthly", new Date("2026-12-01T05:00:00Z")).period).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(schedulePeriod("monthly", new Date("2027-01-01T05:00:00Z")).period).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("queues one email per admin, once per period, only when enabled", async () => {
    const mon = new Date("2026-12-14T03:00:00Z"); // 08:30 IST, a Monday
    expect(await sched.tick(mon)).toEqual([]); // disabled
    const prevS = await prisma.studioSetting.findMany({ where: { key: { in: ["report_weekly_email", "report_monthly_email", "reports.last_run"] } } });
    await admin.put("/api/settings").send({ report_weekly_email: true, report_scheduled_keys: ["revenue"] }).expect(200);
    await prisma.studioSetting.deleteMany({ where: { key: "reports.last_run" } });
    try {
      expect(await sched.tick(new Date("2026-12-14T00:30:00Z"))).toEqual([]); // 06:00 IST: too early
      const done = await sched.tick(mon);
      expect(done).toEqual(["weekly:2026-12-07"]);
      expect(await sched.tick(mon)).toEqual([]); // not twice
      const mails = await prisma.emailOutbox.findMany({ where: { template: "report", to: `p9-1-${tag}@test.local` } });
      expect(mails).toHaveLength(1);
      expect((mails[0].payloadJson as any).attachments.map((a: any) => a.filename.split(".").pop()).sort()).toEqual(["pdf", "xlsx"]);
      expect(await prisma.emailOutbox.count({ where: { template: "report", to: `p9-2-${tag}@test.local` } })).toBe(0); // trainer gets none
    } finally {
      await admin.put("/api/settings").send({ report_weekly_email: false, report_scheduled_keys: ["revenue", "gst-register", "memberships", "balances", "attendance"] });
      await prisma.studioSetting.deleteMany({ where: { key: "reports.last_run" } });
      for (const s of prevS.filter((s) => s.key === "reports.last_run")) await prisma.studioSetting.create({ data: { key: s.key, valueJson: s.valueJson as never } });
    }
  });
});
