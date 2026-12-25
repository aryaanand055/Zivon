import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { defaultPassword as defaultPw } from "@zivon/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { gstSplit, financialYear, invoiceNumber } from "../src/common/billing";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("billing helpers", () => {
  it("splits GST-inclusive amounts", () => {
    expect(gstSplit(118000, 1800)).toEqual({ taxablePaise: 100000, cgstPaise: 9000, sgstPaise: 9000, totalPaise: 118000 });
    const odd = gstSplit(100001, 1800);
    expect(odd.taxablePaise + odd.cgstPaise + odd.sgstPaise).toBe(100001);
  });
  it("uses the Indian financial year and padded numbers", () => {
    expect(financialYear(new Date("2026-12-14T00:00:00Z"))).toBe("2026-27");
    expect(financialYear(new Date("2027-03-31T20:00:00Z"))).toBe("2027-28"); // 1 April in IST
    expect(financialYear(new Date("2027-03-31T10:00:00Z"))).toBe("2026-27");
    expect(invoiceNumber("2026-27", 1)).toBe("ZIV-2026-27-00001");
  });
});

describe("Phase 2: front desk, memberships, payments", () => {
  let app: INestApplication, prisma: PrismaService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `97${tag}${String(n).padStart(2, "0")}`;
  let admin: request.Agent, trainer: request.Agent, trainerId: string, adminId: string;
  const counters: Record<string, number | null> = {};
  const created = { people: [] as string[] };

  const staff = async (key: string, role: "admin" | "trainer", n: number) => {
    const p = await prisma.person.create({
      data: { kind: "staff", fullName: `T ${key}`, phone: ph(n), email: `${key}${tag}@test.local`, staff: { create: { role } },
        credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } },
    });
    created.people.push(p.id);
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { agent, id: p.id };
  };
  const register = (n: number, extra: object = {}) =>
    admin.post("/api/people/members").send({ fullName: `Mem ${n}`, phone: ph(n), email: `m${n}${tag}@test.local`, dob: "1995-05-05", biometricConsent: true, ...extra });
  const pkg = async (name: string, body: object) =>
    (await admin.post("/api/packages").send({ name: `${name} ${tag}`, pricePaise: 100000, durationDays: 30, ...body }).expect(201)).body;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    for (const k of ["member", `invoice:${financialYear(new Date())}`]) counters[k] = (await prisma.counter.findUnique({ where: { key: k } }))?.last ?? null;
    ({ agent: admin, id: adminId } = await staff("adm", "admin", 1));
    ({ agent: trainer, id: trainerId } = await staff("trn", "trainer", 2));
  });

  afterAll(async () => {
    const people = await prisma.person.findMany({ where: { OR: [{ id: { in: created.people } }, { phone: { startsWith: `97${tag}` } }] }, select: { id: true } });
    const ids = people.map((p) => p.id);
    const subs = (await prisma.subscription.findMany({ where: { personId: { in: ids } }, select: { id: true } })).map((s) => s.id);
    const pays = (await prisma.payment.findMany({ where: { subscriptionId: { in: subs } }, select: { id: true } })).map((p) => p.id);
    await prisma.refund.deleteMany({ where: { paymentId: { in: pays } } });
    await prisma.invoice.deleteMany({ where: { paymentId: { in: pays } } });
    await prisma.payment.deleteMany({ where: { id: { in: pays } } });
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.subscription.deleteMany({ where: { id: { in: subs } } });
    const by = { personId: { in: ids } };
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.otpReset.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: ids } } });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.packageRule.deleteMany({ where: { package: { name: { endsWith: ` ${tag}` } } } });
    await prisma.package.deleteMany({ where: { name: { endsWith: ` ${tag}` }, subscriptions: { none: {} } } });
    for (const [k, v] of Object.entries(counters)) { // give back numbers used by this run
      if (v === null) await prisma.counter.deleteMany({ where: { key: k } }); else await prisma.counter.update({ where: { key: k }, data: { last: v } });
    }
    await app.close();
  });

  it("registers members with consent, minors need a guardian, duplicates are blocked", async () => {
    await register(3, { biometricConsent: false }).expect(400);
    await register(3, { dob: "2015-01-01" }).expect(400); // minor without guardian
    const ok = await register(3, { dob: "2015-01-01", guardianName: "Parent", guardianContact: "9000000000", guardianConsent: true }).expect(201);
    expect(ok.body.memberCode).toMatch(/^ZIV-M-\d{4,}$/);
    expect(ok.body.defaultPassword).toBe(defaultPw(ph(3)));
    created.people.push(ok.body.id);
    const dup = await register(3).expect(409);
    expect(dup.body.code).toBe("DUPLICATE");
    await admin.get(`/api/people/check?phone=${ph(3)}`).expect(200).then((r) => expect(r.body[0].field).toBe("phone"));
    // the new member logs in with the default password and must change it
    const login = await request(app.getHttpServer()).post("/api/auth/login").send({ identifier: ok.body.memberCode, password: ok.body.defaultPassword }).expect(200);
    expect(login.body.user.mustChangePassword).toBe(true);
  });

  it("suspend blocks login and kills sessions; archive then restore keeps the same member ID", async () => {
    const m = (await register(4).expect(201)).body;
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(4), password: m.defaultPassword }).expect(200);
    await trainer.post(`/api/people/${m.id}/status`).send({ status: "suspended", reason: "unpaid dues" }).expect(403);
    await admin.post(`/api/people/${m.id}/status`).send({ status: "suspended", reason: "unpaid dues" }).expect(200);
    await agent.get("/api/auth/me").expect(401);
    const blocked = await request(app.getHttpServer()).post("/api/auth/login").send({ identifier: ph(4), password: m.defaultPassword }).expect(403);
    expect(blocked.body.code).toBe("ACCOUNT_UNAVAILABLE");
    await admin.post(`/api/people/${m.id}/status`).send({ status: "archived", reason: "left the studio" }).expect(200);
    const again = await register(4).expect(409);
    expect(again.body.code).toBe("ARCHIVED_EXISTS");
    await admin.post(`/api/people/${m.id}/status`).send({ status: "active", reason: "re-joined" }).expect(200);
    const back = await admin.get(`/api/people/${m.id}`).expect(200);
    expect(back.body.member.memberCode).toBe(m.memberCode);
    await request(app.getHttpServer()).post("/api/auth/login").send({ identifier: m.memberCode, password: m.defaultPassword }).expect(200);
  });

  it("members edit their own phone and email, and the change is logged", async () => {
    const m = (await register(5).expect(201)).body;
    const agent = request.agent(app.getHttpServer());
    await agent.post("/api/auth/login").send({ identifier: ph(5), password: m.defaultPassword }).expect(200);
    await agent.post("/api/auth/change-password").send({ currentPassword: m.defaultPassword, newPassword: PW }).expect(200);
    await agent.patch("/api/people/me/contact").send({ email: `new5${tag}@test.local` }).expect(200);
    await agent.patch("/api/people/me/contact").send({ phone: ph(1) }).expect(409); // belongs to the admin
    expect(await prisma.auditLog.count({ where: { action: "member.contact_change", entityId: m.id } })).toBe(1);
    await agent.get("/api/people").expect(403); // members can't search the desk list
  });

  it("sells memberships, enforces package rules, discounts and permissions", async () => {
    const m = (await register(6).expect(201)).body;
    const gym = await pkg("Gym", {});
    const pt = await pkg("PT", { category: "pt", durationDays: null, sessionCount: 12, consumesSessionOnVisit: true, requiresTrainer: true, pricePaise: 600000 });
    const yoga = await pkg("Yoga", {});
    await admin.post(`/api/packages/${pt.id}/rules`).send({ ruleType: "requires", otherPackageId: gym.id }).expect(201);
    await admin.post(`/api/packages/${yoga.id}/rules`).send({ ruleType: "excludes", otherPackageId: gym.id }).expect(201);

    // PT needs a trainer and an active gym membership first
    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: pt.id }).expect(400);
    const noGym = await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: pt.id, trainerId }).expect(409);
    expect(noGym.body.code).toBe("INCOMPATIBLE");

    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id, complimentary: true }).expect(403);
    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id, discount: { type: "percent", value: 120 } }).expect(400);
    const sub = (await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id, discount: { type: "percent", value: 10 } }).expect(201)).body;
    expect(sub).toMatchObject({ status: "active", priceOriginalPaise: 100000, priceFinalPaise: 90000, gstRateBp: 1800 });
    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id }).expect(409); // overlap with itself
    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: yoga.id }).expect(409); // excluded by gym
    await admin.patch(`/api/packages/${gym.id}`).send({ pricePaise: 500000 }).expect(200);
    expect((await admin.get(`/api/subscriptions/${sub.id}`).expect(200)).body.priceFinalPaise).toBe(90000); // snapshot
    await admin.delete(`/api/packages/${pt.id}/rules/${(await admin.get(`/api/packages/${pt.id}`)).body.rules[0].id}`).expect(200); // pt unused: unlocked
    await admin.post(`/api/packages/${gym.id}/rules`).send({ ruleType: "coexists", otherPackageId: yoga.id }).expect(409); // gym now has a sale: locked

    // complimentary membership by admin is active at once with no payment
    const free = (await admin.post("/api/subscriptions").send({ personId: m.id, custom: { name: `Custom ${tag}`, pricePaise: 50000, durationDays: 7 }, complimentary: true }).expect(201)).body;
    expect(free.status).toBe("active");
    await admin.post("/api/payments").send({ subscriptionId: free.id, amountPaise: 100, method: "cash" }).expect(400);
  });

  it("records part payments, issues GST invoices, then voids and refunds", async () => {
    const m = (await register(7).expect(201)).body;
    const gym = await pkg("Gym2", { pricePaise: 118000 });
    const sub = (await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id }).expect(201)).body;

    const stranger = await staff("trn2", "trainer", 8);
    await trainer.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 200000, method: "cash" }).expect(400); // overpay

    const p1 = (await trainer.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 40000, method: "upi", reference: "UTR1" }).expect(201)).body;
    expect(p1.subscriptionStatus).toBe("active"); // runs from its start date whatever has been paid
    expect(p1.invoice.invoiceNumber).toMatch(/^ZIV-\d{4}-\d{2}-\d{5}$/);
    const p2 = (await trainer.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 20000, method: "cash" }).expect(201)).body;
    expect(p2.subscriptionStatus).toBe("active");
    expect(p2.invoice.seq).toBe(p1.invoice.seq + 1);
    expect(p2.invoice).toMatchObject({ taxablePaise: 16949, cgstPaise: 1525, sgstPaise: 1526 });
    expect(p2.balanceDuePaise).toBe(58000);

    // trainers see the balance, never the payment list
    await trainer.get("/api/payments").expect(403);
    const tview = (await trainer.get(`/api/subscriptions/${sub.id}`).expect(200)).body;
    expect(tview.balanceDuePaise).toBe(58000);
    expect(tview.payments).toBeUndefined();
    expect((await admin.get("/api/payments").expect(200)).body.some((x: { id: string }) => x.id === p1.payment.id)).toBe(true);

    const pdf = await admin.get(`/api/payments/${p1.payment.id}/invoice.pdf`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on("data", (d: Buffer) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); }).expect(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe("%PDF");
    await stranger.agent.get(`/api/payments/${p1.payment.id}/invoice.pdf`).expect(403);

    // voiding the second payment raises the balance due; the membership keeps running, invoice number stays
    await trainer.post(`/api/payments/${p2.payment.id}/void`).send({ reason: "typo" }).expect(403);
    await admin.post(`/api/payments/${p2.payment.id}/void`).send({ reason: "wrong amount" }).expect(200).then((r) => expect(r.body.membershipBackToPending).toBe(false));
    await admin.post(`/api/payments/${p2.payment.id}/void`).send({ reason: "again" }).expect(400);
    expect((await admin.get(`/api/subscriptions/${sub.id}`)).body).toMatchObject({ status: "active", balanceDuePaise: 78000 });

    // pay again, then refund: any refund cancels the membership
    const p3 = (await admin.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 30000, method: "card" }).expect(201)).body;
    expect(p3.subscriptionStatus).toBe("active");
    await admin.post(`/api/payments/${p3.payment.id}/refund`).send({ amountPaise: 999999, reason: "too much" }).expect(400);
    await trainer.post(`/api/payments/${p3.payment.id}/refund`).send({ amountPaise: 100, reason: "no" }).expect(403);
    await admin.post(`/api/payments/${p3.payment.id}/refund`).send({ amountPaise: 5000, reason: "client left", notes: "cash returned" }).expect(201);
    const after = (await admin.get(`/api/subscriptions/${sub.id}`)).body;
    expect(after.status).toBe("cancelled");
    expect(after.events.map((e: { action: string }) => e.action)).toEqual(expect.arrayContaining(["created", "cancelled_by_refund"]));
    await admin.post("/api/payments").send({ subscriptionId: sub.id, amountPaise: 100, method: "cash" }).expect(400);
  });

  it("admin adjustments need a reason and extend, pause and resume correctly", async () => {
    const m = (await register(9).expect(201)).body;
    const free = (await admin.post("/api/subscriptions").send({ personId: m.id, custom: { name: `Adj ${tag}`, pricePaise: 1000, durationDays: 10, sessionCount: 5 }, complimentary: true }).expect(201)).body;
    await trainer.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "cancel", reason: "nope" }).expect(403);
    await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "extend", days: 5 }).expect(400); // reason missing
    const ext = (await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "extend", days: 5, reason: "studio closed" }).expect(200)).body;
    expect(new Date(ext.endDate).getTime() - new Date(free.endDate).getTime()).toBe(5 * 86400_000);
    expect((await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "add_sessions", count: 2, reason: "goodwill" }).expect(200)).body.sessionsTotal).toBe(7);
    await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "pause", reason: "travel" }).expect(200).then((r) => expect(r.body.status).toBe("paused"));
    await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "resume", reason: "back" }).expect(200).then((r) => expect(r.body.status).toBe("active"));
    await admin.post(`/api/subscriptions/${free.id}/adjust`).send({ action: "cancel", reason: "refund request" }).expect(200).then((r) => expect(r.body.status).toBe("cancelled"));
    expect(await prisma.subscriptionEvent.count({ where: { subscriptionId: free.id } })).toBe(6);
  });

  it("search forgives spelling and puts people likely to pay first", async () => {
    const make = (n: number, fullName: string) => register(n, { fullName }).expect(201);
    const paid = (await make(20, `Zyxwell Karthik ${tag}`)).body;
    const owes = (await make(21, `Zyxwell Karthik ${tag}`)).body;
    const gym = await pkg("Gym5", {});
    await admin.post("/api/subscriptions").send({ personId: owes.id, packageId: gym.id }).expect(201);
    const full = (await admin.post("/api/subscriptions").send({ personId: paid.id, packageId: gym.id }).expect(201)).body;
    await admin.post("/api/payments").send({ subscriptionId: full.id, amountPaise: full.priceFinalPaise, method: "cash" }).expect(201);
    const found = (await trainer.get(`/api/people?q=zyxwel kartik`).expect(200)).body;
    expect(found.map((x: { id: string }) => x.id).slice(0, 2)).toEqual([owes.id, paid.id]);
    expect(found[0].note).toMatch(/due$/);
    expect(found[0].score).toBeUndefined();
    for (const s of await prisma.subscription.findMany({ where: { personId: { in: [owes.id, paid.id] } } }))
      await admin.post(`/api/subscriptions/${s.id}/adjust`).send({ action: "cancel", reason: "test cleanup" }).expect(200);
  });

  it("trainers search members and can open any profile to sell or collect", async () => {
    const found = (await trainer.get(`/api/people?q=Mem`).expect(200)).body;
    expect(found.length).toBeGreaterThan(0);
    expect(found[0].email).toBeUndefined();
    const m = (await register(10).expect(201)).body;
    await trainer.get(`/api/people/${m.id}`).expect(200);
    // a membership someone else sold: the trainer can still see the balance and collect it, without the payment history
    const other = await pkg("Gym4", {});
    const sold = (await admin.post("/api/subscriptions").send({ personId: m.id, packageId: other.id }).expect(201)).body;
    expect((await trainer.get(`/api/subscriptions/${sold.id}`).expect(200)).body.payments).toBeUndefined();
    const taken = (await trainer.post("/api/payments").send({ subscriptionId: sold.id, amountPaise: 1000, method: "cash" }).expect(201)).body;
    await trainer.get(`/api/payments/${taken.payment.id}/invoice.pdf`).expect(200);
    await admin.post(`/api/subscriptions/${sold.id}/adjust`).send({ action: "cancel", reason: "test cleanup" }).expect(200);
    const gym = await pkg("Gym3", {});
    await trainer.post("/api/subscriptions").send({ personId: m.id, packageId: gym.id, trainerId }).expect(201);
    const prof = (await trainer.get(`/api/people/${m.id}`).expect(200)).body;
    expect(prof.balanceDuePaise).toBe(100000);
  });
});
