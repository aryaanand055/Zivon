import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { addDays, isoDate, todayIst } from "../src/common/billing";
import { NotificationsService } from "../src/notifications/notifications.service";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 4: member website", () => {
  let app: INestApplication, prisma: PrismaService, notes: NotificationsService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `95${tag}${String(n).padStart(2, "0")}`;
  const today = isoDate(todayIst());
  let admin: request.Agent, trainer: request.Agent, trainerId: string;
  const ids: string[] = [];
  const annTitle = `Notice ${tag}`;

  const staff = async (key: string, role: "admin" | "trainer", n: number) => {
    const p = await prisma.person.create({
      data: { kind: "staff", fullName: `S ${key}`, phone: ph(n), email: `${key}${tag}@test.local`, staff: { create: { role } },
        credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } },
    });
    ids.push(p.id);
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { agent, id: p.id };
  };
  const member = async (n: number) => {
    const r = await admin.post("/api/people/members").send({ fullName: `M ${n}`, phone: ph(n), email: `m${n}${tag}@test.local`, dob: "1990-01-01", biometricConsent: true }).expect(201);
    ids.push(r.body.id);
    await prisma.credential.update({ where: { personId: r.body.id }, data: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } });
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { id: r.body.id as string, agent };
  };
  const sell = async (personId: string, body: object) =>
    (await admin.post("/api/subscriptions").send({ personId, startDate: today, custom: { name: `Plan ${tag}`, pricePaise: 100000, durationDays: 30 }, ...body }).expect(201)).body;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    notes = app.get(NotificationsService);
    ({ agent: admin } = await staff("adm", "admin", 1));
    ({ agent: trainer, id: trainerId } = await staff("trn", "trainer", 2));
  });

  afterAll(async () => {
    const pid = (await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `95${tag}` } }] }, select: { id: true } })).map((p) => p.id);
    const subs = (await prisma.subscription.findMany({ where: { personId: { in: pid } }, select: { id: true } })).map((s) => s.id);
    const pays = (await prisma.payment.findMany({ where: { subscriptionId: { in: subs } }, select: { id: true } })).map((p) => p.id);
    await prisma.invoice.deleteMany({ where: { paymentId: { in: pays } } });
    await prisma.refund.deleteMany({ where: { paymentId: { in: pays } } });
    await prisma.payment.deleteMany({ where: { id: { in: pays } } });
    await prisma.sessionUse.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.attendanceSession.deleteMany({ where: { personId: { in: pid } } });
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.subscription.deleteMany({ where: { id: { in: subs } } });
    const by = { personId: { in: pid } };
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.goal.deleteMany({ where: by }); await prisma.measurement.deleteMany({ where: by });
    await prisma.announcement.deleteMany({ where: { title: annTitle } });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.otpReset.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    await prisma.package.deleteMany({ where: { name: `Plan ${tag}`, subscriptions: { none: {} } } });
    await app.close();
  });

  it("only members can use /me, and each sees only their own data", async () => {
    const a = await member(3), b = await member(4);
    await admin.get("/api/me/home").expect(403);
    await trainer.get("/api/me/home").expect(403);
    await request(app.getHttpServer()).get("/api/me/home").expect(401);
    const home = (await a.agent.get("/api/me/home").expect(200)).body;
    expect(home).toMatchObject({ name: "M 3", visitsThisMonth: 0, totalVisits: 0, membership: null, visitGoal: null });
    const subA = await sell(a.id, { complimentary: true });
    expect((await a.agent.get("/api/me/memberships").expect(200)).body).toHaveLength(1);
    expect((await b.agent.get("/api/me/memberships").expect(200)).body).toHaveLength(0);
    expect(subA.id).toBeTruthy();
  });

  it("memberships show balance and receipts; receipts are private and voided ones vanish", async () => {
    const a = await member(5), b = await member(6);
    const sub = await sell(a.id, {});
    const pay = (await admin.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 60000, method: "cash" }).expect(201)).body;
    const [m] = (await a.agent.get("/api/me/memberships").expect(200)).body;
    expect(m).toMatchObject({ status: "active", pricePaise: 100000, paidPaise: 60000, balanceDuePaise: 40000 });
    expect(m.payments[0]).toMatchObject({ amountPaise: 60000, invoiceNumber: pay.invoice.invoiceNumber });
    const pdf = await a.agent.get(`/api/me/payments/${pay.payment.id}/invoice.pdf`).expect(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    await b.agent.get(`/api/me/payments/${pay.payment.id}/invoice.pdf`).expect(404);
    await b.agent.post(`/api/me/payments/${pay.payment.id}/resend`).expect(404);
    await a.agent.post(`/api/me/payments/${pay.payment.id}/resend`).expect(200);
    // The member gets in-app notices for the payment and the activation.
    const n = (await a.agent.get("/api/me/notifications").expect(200)).body;
    expect(n.unread).toBe(2);
    expect(n.items.map((x: any) => x.type).sort()).toEqual(["membership", "payment"]);
    await a.agent.post("/api/me/notifications/read").send({}).expect(200);
    expect((await a.agent.get("/api/me/notifications").expect(200)).body.unread).toBe(0);
    await admin.post(`/api/payments/${pay.payment.id}/void`).send({ reason: "entered twice" }).expect(200);
    await a.agent.get(`/api/me/payments/${pay.payment.id}/invoice.pdf`).expect(404);
    expect((await a.agent.get("/api/me/memberships").expect(200)).body[0].paidPaise).toBe(0);
  });

  it("packages are view-only for members", async () => {
    const a = await member(7);
    const list = (await a.agent.get("/api/packages").expect(200)).body;
    expect(Array.isArray(list)).toBe(true);
    await a.agent.post("/api/packages").send({ name: "x" }).expect(403);
    await a.agent.post("/api/subscriptions").send({}).expect(403);
  });

  it("visits: calendar, counts and the monthly goal", async () => {
    const a = await member(8);
    await sell(a.id, { complimentary: true });
    const day = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00.000Z`);
    const yest = isoDate(addDays(todayIst(), -1));
    for (const [d, extra] of [[today, false], [yest, false], [yest, true]] as const) {
      await prisma.attendanceSession.create({
        data: { personId: a.id, checkInAt: day(d, extra ? 8 : 3), checkOutAt: day(d, extra ? 9 : 4), source: "scan", closeSource: extra ? "system_autoclose" : "scan", day: new Date(d), isFirstOfDay: !extra, status: "closed" },
      });
    }
    await prisma.attendanceSession.create({ data: { personId: a.id, checkInAt: day(yest, 5), source: "scan", day: new Date(yest), isFirstOfDay: false, status: "voided" } });
    const at = (await a.agent.get("/api/me/attendance").expect(200)).body;
    expect(at.sessions.length).toBe(3); // voided one hidden
    expect(at.sessions.some((s: any) => s.autoClosed)).toBe(true);
    expect(at.thisYear).toBeGreaterThanOrEqual(2);
    expect(new Set(at.visitDays).has(yest) || today.slice(0, 7) !== yest.slice(0, 7)).toBe(true);
    await a.agent.get("/api/me/attendance?month=2026-13").expect(400);
    await a.agent.put("/api/me/goal/visits").send({ target: 0 }).expect(400);
    await a.agent.put("/api/me/goal/visits").send({ target: 12 }).expect(200);
    const home = (await a.agent.get("/api/me/home").expect(200)).body;
    expect(home.visitGoal).toBe(12);
    expect(home.totalVisits).toBe(2); // two distinct days
    expect(home.membership.status).toBe("active");
    await a.agent.delete("/api/me/goal/visits").expect(200);
    expect((await a.agent.get("/api/me/home").expect(200)).body.visitGoal).toBeNull();
  });

  it("body measurements: member and trainer can enter, trainers only see their own clients", async () => {
    const a = await member(9), b = await member(10);
    await a.agent.post("/api/me/measurements").send({}).expect(400);
    await a.agent.post("/api/me/measurements").send({ weightKg: 70, measuredOn: "2999-01-01" }).expect(400);
    const mine = (await a.agent.post("/api/me/measurements").send({ weightKg: 70.5, waistCm: 82, measuredOn: "2026-01-05" }).expect(201)).body;
    await a.agent.put("/api/me/goals/body").send({ field: "weightKg", target: 66 }).expect(200);
    await a.agent.put("/api/me/goals/body").send({ field: "nope", target: 1 }).expect(400);
    // Trainer is not assigned yet.
    await trainer.get(`/api/people/${a.id}/measurements`).expect(403);
    await sell(a.id, { complimentary: true, trainerId });
    await trainer.post(`/api/people/${a.id}/measurements`).send({ weightKg: 69, measuredOn: "2026-02-05" }).expect(201);
    await trainer.get(`/api/people/${b.id}/measurements`).expect(403);
    const list = (await a.agent.get("/api/me/measurements").expect(200)).body;
    expect(list.items.map((x: any) => x.weightKg)).toEqual([70.5, 69]);
    expect(list.goals).toEqual({ weightKg: 66 });
    // A member can remove their own entry but not one the trainer made.
    await a.agent.delete(`/api/me/measurements/${list.items[1].id}`).expect(403);
    await a.agent.delete(`/api/me/measurements/${mine.id}`).expect(200);
    await b.agent.get(`/api/me/measurements`).expect(200).then((r) => expect(r.body.items).toHaveLength(0));
    await admin.get(`/api/people/${a.id}/measurements`).expect(200);
  });

  it("profile: contact edits are logged, privacy toggles save, deletion archives and blocks login", async () => {
    const a = await member(11);
    const prof = (await a.agent.get("/api/me/profile").expect(200)).body;
    expect(prof).toMatchObject({ fullName: "M 11", privacy: { profilePrivate: false, showNameOnScreen: false, leaderboardVisible: true } });
    await a.agent.patch("/api/people/me/contact").send({ email: `new11${tag}@test.local` }).expect(200);
    expect(await prisma.auditLog.count({ where: { entityId: a.id, action: "member.contact_change" } })).toBe(1);
    const priv = (await a.agent.patch("/api/me/privacy").send({ profilePrivate: true, leaderboardVisible: false }).expect(200)).body;
    expect(priv).toMatchObject({ profilePrivate: true, leaderboardVisible: false, showNameOnScreen: false });
    await a.agent.patch("/api/me/privacy").send({ profilePrivate: "yes" }).expect(400);
    expect((await a.agent.get("/api/me/studio").expect(200)).body.name).toBeTruthy();
    await a.agent.post("/api/me/request-deletion").send({ password: "wrong" }).expect(403);
    await a.agent.post("/api/me/request-deletion").send({ password: PW }).expect(200);
    expect((await prisma.person.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("archived");
    await a.agent.get("/api/me/home").expect(401);
    await request(app.getHttpServer()).post("/api/auth/login").send({ identifier: ph(11), password: PW }).expect(403);
    expect(await prisma.person.count({ where: { id: a.id } })).toBe(1); // nothing erased
  });

  it("notification preferences control email, and reminders are sent once", async () => {
    const a = await member(12);
    const prefs = (await a.agent.get("/api/me/notification-prefs").expect(200)).body;
    expect(prefs.map((p: any) => p.type).sort()).toEqual(["achievement", "announcement", "challenge", "expiry", "friend", "membership", "merch", "payment"]);
    expect(prefs.every((p: any) => p.emailEnabled)).toBe(true);
    await a.agent.put("/api/me/notification-prefs").send({ type: "expiry", emailEnabled: false }).expect(200);
    await a.agent.put("/api/me/notification-prefs").send({ type: "bogus", emailEnabled: false }).expect(400);
    await sell(a.id, { complimentary: true, custom: { name: `Plan ${tag}`, pricePaise: 100000, durationDays: 3 } });
    expect(await notes.expiryReminders(todayIst())).toBeGreaterThanOrEqual(1);
    const again = await notes.expiryReminders(todayIst());
    const mine = (await a.agent.get("/api/me/notifications").expect(200)).body.items.filter((i: any) => i.type === "expiry");
    expect(mine).toHaveLength(1);
    void again;
    // Email was switched off for this type, so only the in-app notice exists.
    expect(await prisma.emailOutbox.count({ where: { to: `m12${tag}@test.local`, template: "notification" } })).toBe(0);
    await a.agent.put("/api/me/notification-prefs").send({ type: "membership", emailEnabled: true }).expect(200);
  });

  it("announcements: admins publish, every member sees the live ones, trainers and members can't publish", async () => {
    const a = await member(13);
    await trainer.post("/api/announcements").send({ title: annTitle, body: "x" }).expect(403);
    await a.agent.post("/api/announcements").send({ title: annTitle, body: "x" }).expect(403);
    const live = (await admin.post("/api/announcements").send({ title: annTitle, body: "Closed on Sunday for cleaning." }).expect(201)).body;
    const later = (await admin.post("/api/announcements").send({ title: annTitle, body: "Later", publishFrom: new Date(Date.now() + 86400_000).toISOString() }).expect(201)).body;
    const seen = (await a.agent.get("/api/me/announcements").expect(200)).body.filter((x: any) => x.title === annTitle);
    expect(seen.map((x: any) => x.id)).toEqual([live.id]);
    expect((await a.agent.get("/api/me/notifications").expect(200)).body.items.some((i: any) => i.type === "announcement")).toBe(true);
    await admin.delete(`/api/announcements/${live.id}`).expect(200);
    expect((await a.agent.get("/api/me/announcements").expect(200)).body.filter((x: any) => x.title === annTitle)).toHaveLength(0);
    void later;
  });

  it("a suspended member can't log in", async () => {
    const a = await member(14);
    await admin.post(`/api/people/${a.id}/status`).send({ status: "suspended", reason: "unpaid dues" }).expect(200);
    await a.agent.get("/api/me/home").expect(401);
    await request(app.getHttpServer()).post("/api/auth/login").send({ identifier: ph(14), password: PW }).expect(403);
  });
});
