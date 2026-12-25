import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";
import request from "supertest";
import * as shared from "@zivon/shared";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { addDays, isoDate, todayIst } from "../src/common/billing";
import { computeStreaks, RewardsService } from "../src/rewards/rewards.service";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;
const monday = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7));

describe("Phase 6: rewards, character, store", () => {
  let app: INestApplication, prisma: PrismaService, rewards: RewardsService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `93${tag}${String(n).padStart(2, "0")}`;
  const ids: string[] = [];
  const items: string[] = [];
  let admin: request.Agent, trainer: request.Agent;
  let savedRules: { code: string; xp: number; coins: number; configJson: unknown }[];

  const staff = async (key: string, role: "admin" | "trainer", n: number) => {
    const p = await prisma.person.create({ data: { kind: "staff", fullName: `S ${key}`, phone: ph(n), email: `${key}${tag}@test.local`, staff: { create: { role } }, credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } } });
    ids.push(p.id);
    const a = request.agent(app.getHttpServer()); await a.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return a;
  };
  const member = async (n: number) => {
    const r = await admin.post("/api/people/members").send({ fullName: `M ${n}`, phone: ph(n), dob: "1990-01-01", biometricConsent: true }).expect(201);
    ids.push(r.body.id);
    await prisma.credential.update({ where: { personId: r.body.id }, data: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } });
    const agent = request.agent(app.getHttpServer()); await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { id: r.body.id as string, agent };
  };
  const plan = (personId: string) => admin.post("/api/subscriptions").send({ personId, startDate: isoDate(addDays(todayIst(), -200)), complimentary: true, custom: { name: `Plan ${tag}`, pricePaise: 100, durationDays: 400 } }).expect(201);
  const visitDay = (personId: string, d: Date, eligible = true) => prisma.attendanceSession.create({
    data: { personId, checkInAt: new Date(d.getTime() + 3 * 3600_000), checkOutAt: new Date(d.getTime() + 4 * 3600_000), source: "scan", closeSource: "scan", day: d, isFirstOfDay: true, rewardEligible: eligible, status: "closed" } });
  /** Four finished weeks with three visits each (Mon, Wed, Fri). */
  const fourWeeks = async (personId: string) => {
    const start = addDays(monday(todayIst()), -28);
    for (let w = 0; w < 4; w++) for (const off of [0, 2, 4]) await visitDay(personId, addDays(start, w * 7 + off));
  };
  const ledgerSum = async (personId: string, kind: "xp" | "coin") => (await prisma.rewardLedger.aggregate({ where: { personId, kind }, _sum: { amount: true } }))._sum.amount ?? 0;
  const item = async (body: object) => { const r = await admin.post("/api/catalog").send(body).expect(201); items.push(r.body.id); return r.body.id as string; };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
    prisma = app.get(PrismaService); rewards = app.get(RewardsService);
    savedRules = await prisma.rewardRule.findMany();
    admin = await staff("adm", "admin", 1); trainer = await staff("trn", "trainer", 2);
  });

  afterAll(async () => {
    const pid = (await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `93${tag}` } }] }, select: { id: true } })).map((p) => p.id);
    const by = { personId: { in: pid } };
    const subs = (await prisma.subscription.findMany({ where: by, select: { id: true } })).map((s) => s.id);
    await prisma.storePurchase.deleteMany({ where: by }); await prisma.inventoryItem.deleteMany({ where: by });
    await prisma.catalogItem.deleteMany({ where: { OR: [{ id: { in: items } }, { name: { endsWith: ` ${tag}` } }] } });
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.achievement.deleteMany({ where: { name: { endsWith: ` ${tag}` } } });
    await prisma.character.deleteMany({ where: by }); await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.attendanceSession.deleteMany({ where: by }); await prisma.sessionUse.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } }); await prisma.subscription.deleteMany({ where: { id: { in: subs } } });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    await prisma.package.deleteMany({ where: { name: `Plan ${tag}`, subscriptions: { none: {} } } });
    await prisma.rewardRule.deleteMany({});
    if (savedRules.length) await prisma.rewardRule.createMany({ data: savedRules.map((r) => ({ code: r.code, xp: r.xp, coins: r.coins, configJson: (r.configJson ?? undefined) as never })) });
    await app.close();
  });

  it("streak maths: weeks run Monday to Sunday, freezes cover a short week, a miss resets", () => {
    const today = new Date("2026-12-16T00:00:00Z"); // a Wednesday
    const d = (s: string) => s;
    // Weeks of 30 Nov, 7 Dec: 5 visits then 3 visits (2 freezes cover it). This week (14 Dec): 1 visit so far.
    const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-09", "2026-12-11", "2026-12-14"].map(d);
    const r = computeStreaks(days, new Set(), today, 5, 2);
    expect(r.metWeeks).toEqual(["2026-11-30", "2026-12-07"]);
    expect(r).toMatchObject({ current: 2, longest: 2, weekVisits: 1, freezesLeft: 2 });
    // Only 2 visits in a finished week: the streak resets.
    const broke = computeStreaks(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-07", "2026-12-08"], new Set(), today, 5, 2);
    expect(broke.metWeeks).toEqual(["2026-11-30"]);
    expect(broke.current).toBe(0);
    expect(broke.longest).toBe(1);
    // A holiday this week uses one freeze; reaching the target this week counts as already met.
    const hol = computeStreaks(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"].filter((x) => x <= "2026-12-16"), new Set(["2026-12-17"]), today, 5, 2);
    expect(hol.freezesLeft).toBe(1);
    expect(computeStreaks([], new Set(), today, 5, 2)).toMatchObject({ current: 0, longest: 0 });
    expect(computeStreaks(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"], new Set(), new Date("2026-12-19T00:00:00Z"), 5, 2).current).toBe(1);
  });

  it("visits, weekly streaks and milestones are credited once, with the default rates", async () => {
    const m = await member(3);
    await fourWeeks(m.id);
    const first = await rewards.reconcile(m.id);
    // 12 visits x10, 4 weeks x50, 10-visit milestone 100, 4-week streak milestone 200
    expect(await ledgerSum(m.id, "xp")).toBe(120 + 200 + 100 + 200);
    expect(await ledgerSum(m.id, "coin")).toBe(620);
    expect(first.stats).toMatchObject({ visitTotal: 12, currentStreakWeeks: 4, longestStreakWeeks: 4, level: 4 });
    expect(first.credited.sort()).toEqual(["sm:4", "vm:10"]);
    const rows = await prisma.rewardLedger.count({ where: { personId: m.id } });
    await rewards.reconcile(m.id); // nothing new
    expect(await prisma.rewardLedger.count({ where: { personId: m.id } })).toBe(rows);
    const sum = (await m.agent.get("/api/me/rewards").expect(200)).body;
    expect(sum).toMatchObject({ xp: 620, coins: 620, level: 4, visitTotal: 12, streak: { current: 4, longest: 4, target: 5, freezesLeft: 2 } });
    expect(sum.recent.length).toBeGreaterThan(0);
    const ach = (await m.agent.get("/api/me/achievements").expect(200)).body;
    expect(ach.filter((a: any) => a.earnedAt).map((a: any) => a.code).sort()).toEqual(["first_visit", "streak_4", "visits_10"]);
    expect(ach.find((a: any) => a.code === "visits_50").progress).toBe(12);
  });

  it("a corrected visit reverses its XP and coins, a restored one comes back, rate changes don't rewrite history", async () => {
    const m = await member(4);
    const sessions = [];
    for (const back of [7, 14, 21]) sessions.push(await visitDay(m.id, addDays(todayIst(), -back))); // one per week: no weekly streak credit
    await rewards.reconcile(m.id);
    expect(await ledgerSum(m.id, "xp")).toBe(30);
    await prisma.attendanceSession.update({ where: { id: sessions[0].id }, data: { status: "voided" } });
    await rewards.reconcile(m.id);
    expect(await ledgerSum(m.id, "xp")).toBe(20);
    expect(await ledgerSum(m.id, "coin")).toBe(20);
    expect(await prisma.rewardLedger.count({ where: { personId: m.id, reasonCode: "reversal" } })).toBe(2); // xp + coin rows; nothing deleted
    // Doubling the visit rate applies only from now on.
    await admin.put("/api/rewards/rules/visit").send({ xp: 20, coins: 20 }).expect(200);
    try {
      await prisma.attendanceSession.update({ where: { id: sessions[0].id }, data: { status: "closed" } });
      await rewards.reconcile(m.id);
      expect(await ledgerSum(m.id, "xp")).toBe(30);   // the restored day returns at its original 10
      await visitDay(m.id, addDays(todayIst(), -28));
      await rewards.reconcile(m.id);
      expect(await ledgerSum(m.id, "xp")).toBe(50);   // a new day earns the new 20
    } finally {
      await admin.put("/api/rewards/rules/visit").send({ xp: 10, coins: 10 }).expect(200);
    }
  });

  it("no membership, no rewards; manual attendance changes flow through to XP", async () => {
    const m = await member(5);
    const day = addDays(todayIst(), -2);
    const body = { personId: m.id, checkInAt: `${isoDate(day)}T03:00:00.000Z`, checkOutAt: `${isoDate(day)}T04:00:00.000Z`, reason: "forgot to scan" };
    const s1 = (await admin.post("/api/attendance/sessions").send(body).expect(201)).body;
    expect(await ledgerSum(m.id, "xp")).toBe(0); // no active membership that day
    await admin.post(`/api/attendance/sessions/${s1.id}/void`).send({ reason: "test" }).expect(200);
    await plan(m.id);
    const s2 = (await admin.post("/api/attendance/sessions").send(body).expect(201)).body;
    expect(await ledgerSum(m.id, "xp")).toBe(10);
    await admin.post(`/api/attendance/sessions/${s2.id}/void`).send({ reason: "duplicate" }).expect(200);
    expect(await ledgerSum(m.id, "xp")).toBe(0);
    expect((await m.agent.get("/api/me/rewards").expect(200)).body.visitTotal).toBe(0);
  });

  it("manual awards and deductions: admins only, with a reason, may go below zero", async () => {
    const m = await member(6);
    await trainer.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: 50, reason: "gift" }).expect(403);
    await m.agent.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: 50, reason: "gift" }).expect(403);
    await admin.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: 50, reason: "x" }).expect(400);
    await admin.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: 0, reason: "nothing" }).expect(400);
    const up = (await admin.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: 50, reason: "Event winner" }).expect(200)).body;
    expect(up.coins).toBe(50);
    const down = (await admin.post("/api/rewards/manual").send({ personId: m.id, kind: "coin", amount: -80, reason: "Correction" }).expect(200)).body;
    expect(down.coins).toBe(-30);
    expect(down.recent.map((r: any) => r.reason)).toEqual(expect.arrayContaining(["Event winner", "Correction"]));
    expect(await prisma.auditLog.count({ where: { entityId: m.id, action: "rewards.manual" } })).toBe(2);
    await admin.get(`/api/rewards/member/${m.id}`).expect(200);
    await trainer.get(`/api/rewards/member/${m.id}`).expect(403);
  });

  it("store: level, gating, price and limited stock are enforced; purchases spend coins and fill the inventory", async () => {
    const rich = await member(7), poor = await member(8);
    await fourWeeks(rich.id); await rewards.reconcile(rich.id);   // 620 coins, level 4, 4-week streak
    const cheap = await item({ type: "title", name: `Cheap ${tag}`, payload: { text: "Cheap one" }, coinPrice: 100 });
    const lvl = await item({ type: "badge", name: `Lvl ${tag}`, payload: { text: "★ Lvl" }, coinPrice: 10, minLevel: 9 });
    const gated = await item({ type: "title", name: `Gated ${tag}`, payload: { text: "Long streak" }, coinPrice: 0, gating: { type: "streak_weeks", value: 12 } });
    const earned = await item({ type: "title", name: `Earned ${tag}`, payload: { text: "Four weeks" }, coinPrice: 0, gating: { type: "streak_weeks", value: 4 } });
    const limited = await item({ type: "effect", name: `Limited ${tag}`, payload: { effect: "poof" }, coinPrice: 50, stockLimit: 1 });
    const pricey = await item({ type: "outfit", name: `Pricey ${tag}`, payload: { top: "hoodie", topColor: shared.PALETTE[0] }, coinPrice: 5000 });
    const store = (await rich.agent.get("/api/me/store").expect(200)).body;
    const by = (id: string) => store.items.find((i: any) => i.id === id);
    expect(by(cheap)).toMatchObject({ canBuy: true, lockedBy: null });
    expect(by(lvl).lockedBy).toMatch(/level 9/);
    expect(by(gated).lockedBy).toMatch(/12-week streak/);
    expect(by(earned).canBuy).toBe(true);
    expect(by(pricey)).toMatchObject({ canBuy: false, tooExpensive: true });
    await rich.agent.post(`/api/me/store/${lvl}/buy`).expect(400);
    await rich.agent.post(`/api/me/store/${gated}/buy`).expect(400);
    await rich.agent.post(`/api/me/store/${pricey}/buy`).expect(400).then((r) => expect(r.body.code).toBe("NOT_ENOUGH_COINS"));
    const bought = (await rich.agent.post(`/api/me/store/${cheap}/buy`).expect(200)).body;
    expect(bought.coinsLeft).toBe(520);
    await rich.agent.post(`/api/me/store/${cheap}/buy`).expect(409);
    await rich.agent.post(`/api/me/store/${earned}/buy`).expect(200);   // free, but earned
    expect(await ledgerSum(rich.id, "coin")).toBe(520);
    expect((await prisma.rewardLedger.findFirstOrThrow({ where: { personId: rich.id, reasonCode: "purchase" } })).amount).toBe(-100);
    expect((await rich.agent.get("/api/me/rewards").expect(200)).body.coins).toBe(520);
    // Nobody can buy without coins, and a member can't go negative.
    await poor.agent.post(`/api/me/store/${cheap}/buy`).expect(400);
    // Only one copy of a limited item exists: two members race for it.
    await admin.post("/api/rewards/manual").send({ personId: poor.id, kind: "coin", amount: 200, reason: "test coins" }).expect(200);
    const [a, b] = await Promise.all([rich.agent.post(`/api/me/store/${limited}/buy`), poor.agent.post(`/api/me/store/${limited}/buy`)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await prisma.catalogItem.findUniqueOrThrow({ where: { id: limited } })).stockSold).toBe(1);
    const after = (await poor.agent.get("/api/me/store").expect(200)).body.items.find((i: any) => i.id === limited);
    expect(after.soldOut || after.owned).toBe(true);
  });

  it("character: pick a look, equip only owned items of the right kind, choose entrance and departure", async () => {
    const m = await member(9);
    await fourWeeks(m.id); await rewards.reconcile(m.id);
    // Default items belong to everyone from the start.
    const starter = (await prisma.catalogItem.create({ data: { type: "outfit", name: `Starter ${tag}`, payloadJson: { top: "tee", topColor: shared.PALETTE[10] }, isDefault: true } })).id;
    items.push(starter);
    const c0 = (await m.agent.get("/api/me/character").expect(200)).body;
    expect(c0).toMatchObject({ entrance: "walk", exit: "walk", level: 4 });
    expect(c0.owned.map((o: any) => o.id)).toContain(starter);
    await m.agent.put("/api/me/character/equip").send({ slot: "outfit", itemId: starter }).expect(200);
    await m.agent.put("/api/me/character/appearance").send({ hair: "afro", face: "smirk", skin: shared.SKINS[4] }).expect(200);
    await m.agent.put("/api/me/character/appearance").send({ hair: "mullet" }).expect(400);
    await m.agent.put("/api/me/character/appearance").send({ skin: 12345 }).expect(400);
    const hoodie = await item({ type: "outfit", name: `Hoodie ${tag}`, payload: { top: "hoodie", topColor: shared.PALETTE[8], bottom: "joggers" }, coinPrice: 40 });
    const cap = await item({ type: "accessory", name: `Cap ${tag}`, payload: { accessory: "cap", accColor: shared.PALETTE[10] }, coinPrice: 10 });
    const dance = await item({ type: "animation", name: `Dance ${tag}`, payload: { entrance: "dance" }, coinPrice: 20 });
    const tit = await item({ type: "title", name: `Title ${tag}`, payload: { text: "Test title" }, coinPrice: 5 });
    await m.agent.put("/api/me/character/equip").send({ slot: "outfit", itemId: hoodie }).expect(400).then((r) => expect(r.body.code).toBe("NOT_OWNED"));
    for (const id of [hoodie, cap, dance, tit]) await m.agent.post(`/api/me/store/${id}/buy`).expect(200);
    await m.agent.put("/api/me/character/equip").send({ slot: "shoes", itemId: hoodie }).expect(400); // wrong kind
    await m.agent.put("/api/me/character/equip").send({ slot: "outfit", itemId: hoodie }).expect(200);
    await m.agent.put("/api/me/character/equip").send({ slot: "accessory", itemIds: [cap] }).expect(200);
    await m.agent.put("/api/me/character/equip").send({ slot: "title", itemId: tit }).expect(200);
    await m.agent.put("/api/me/character/equip").send({ slot: "exit", itemId: dance }).expect(400); // an entrance, not a departure
    const done = (await m.agent.put("/api/me/character/equip").send({ slot: "entrance", itemId: dance }).expect(200)).body;
    expect(done.entrance).toBe("dance");
    expect(done.look).toMatchObject({ hair: "afro", face: "smirk", skin: shared.SKINS[4], top: "hoodie", bottom: "joggers", accessories: ["cap"] });
    const eq = (await m.agent.put("/api/me/character/equip").send({ slot: "outfit", itemId: null }).expect(200)).body;
    expect(eq.look.top).not.toBe("hoodie");
    // The entrance screen sees the same look, entrance and title.
    const { token } = (await admin.get("/api/display/link").expect(200)).body;
    const s = await prisma.attendanceSession.create({ data: { personId: m.id, checkInAt: new Date(), source: "scan", day: todayIst(), status: "open" } });
    const snap = (await request(app.getHttpServer()).get(`/api/display/${token}/snapshot`).expect(200)).body;
    const me = snap.people.find((p: any) => p.id === s.id);
    expect(me).toMatchObject({ entrance: "dance", label: "Test title", look: { hair: "afro", accessories: ["cap"] } });
    await prisma.attendanceSession.delete({ where: { id: s.id } });
  });

  it("settings and store admin: admins only, validated, rate changes are logged", async () => {
    await trainer.get("/api/rewards/rules").expect(403);
    await trainer.get("/api/catalog").expect(403);
    const rules = (await admin.get("/api/rewards/rules").expect(200)).body;
    expect(rules.map((r: any) => r.code).sort()).toEqual(["streak_milestone", "visit", "visit_milestone", "weekly_streak"]);
    await admin.put("/api/rewards/rules/visit").send({ xp: -1, coins: 5 }).expect(400);
    await admin.put("/api/rewards/rules/weekly_streak").send({ xp: 5, coins: 5, config: { targetDays: 9, freezes: 2 } }).expect(400);
    await admin.put("/api/rewards/rules/nope").send({ xp: 1, coins: 1 }).expect(400);
    await admin.put("/api/rewards/rules/visit").send({ xp: 12, coins: 11 }).expect(200);
    expect(await prisma.auditLog.count({ where: { action: "rewards.rule_change", entityId: "visit" } })).toBeGreaterThan(0);
    await admin.put("/api/rewards/rules/visit").send({ xp: 10, coins: 10 }).expect(200);
    const ach = (await admin.post("/api/rewards/achievements").send({ name: `Custom ${tag}`, description: "Ten visits, again", ruleType: "visits", threshold: 10 }).expect(201)).body;
    await admin.patch(`/api/rewards/achievements/${ach.id}`).send({ threshold: 20 }).expect(200);
    await admin.post("/api/catalog").send({ type: "outfit", name: `Bad ${tag}`, payload: { top: "cape" }, coinPrice: 10 }).expect(400);
    await admin.post("/api/catalog").send({ type: "title", name: `Bad ${tag}`, payload: { text: "x" }, coinPrice: 10 }).expect(400);
    await admin.post("/api/catalog").send({ type: "accessory", name: `Bad ${tag}`, payload: { accessory: "cap", accColor: 1 }, coinPrice: 10 }).expect(400);
    const sold = await item({ type: "title", name: `Sold ${tag}`, payload: { text: "Sold out" }, coinPrice: 0, stockLimit: 5 });
    await prisma.catalogItem.update({ where: { id: sold }, data: { stockSold: 3 } });
    await admin.patch(`/api/catalog/${sold}`).send({ stockLimit: 2 }).expect(400);
    await admin.patch(`/api/catalog/${sold}`).send({ active: false }).expect(200);
    expect((await admin.get("/api/catalog").expect(200)).body.find((i: any) => i.id === sold)).toMatchObject({ sold: 3, active: false });
  });

  it("the look lists shared with the API match the character generator", () => {
    const blocky = readFileSync(join(__dirname, "../../display/src/gym/blocky.js"), "utf8");
    const anims = readFileSync(join(__dirname, "../../display/src/gym/anims.js"), "utf8");
    const hairJs = readFileSync(join(__dirname, "../../display/src/gym/hair.js"), "utf8");
    const facesJs = readFileSync(join(__dirname, "../../display/src/gym/faces.js"), "utf8");
    const arr = (src: string, name: string) => { const m = src.match(new RegExp(`export const ${name}=\\[([^\\]]*)\\]`)); if (!m) throw new Error(`${name} not found`); return m[1].split(",").map((x) => x.trim()).filter(Boolean).map((x) => x.slice(1, -1)); };
    const list = (name: string) => {
      const m = blocky.match(new RegExp(`export const ${name}=\\[([^\\]]*)\\]`));
      if (!m) throw new Error(`${name} not found in blocky.js`);
      return m[1].split(",").map((x) => x.trim()).filter(Boolean).map((x) => (x.startsWith("'") ? x.slice(1, -1) : Number(x)));
    };
    expect(shared.SKINS).toEqual(list("SKINS")); expect(shared.HAIR_STYLES).toEqual(arr(hairJs, "HAIR_IDS")); expect(shared.MUSTACHES).toEqual(arr(hairJs, "MUSTACHES")); expect(shared.BEARDS).toEqual(arr(hairJs, "BEARDS")); expect(shared.FACES).toEqual([...facesJs.matchAll(/^ \['(\w+)','/gm)].map((x) => x[1]));
    expect(shared.TOPS).toEqual(list("TOPS")); expect(shared.TOP_DESIGNS).toEqual(list("TOP_DESIGNS")); expect(shared.BOTTOMS).toEqual(list("BOTTOMS"));
    expect(shared.BOTTOM_DESIGNS).toEqual(list("BOTTOM_DESIGNS")); expect(shared.DRESSES).toEqual(list("DRESSES")); expect(shared.SHOES).toEqual(list("SHOES")); expect(shared.ACCESSORIES).toEqual(list("ACCESSORIES"));
    const keys = (name: string) => { const a = anims.indexOf(`export const ${name}={`); const body = anims.slice(a, anims.indexOf("\n};", a)); return [...body.matchAll(/^ (\w+):\{/gm)].map((x) => x[1]); };
    expect(shared.ENTRANCES).toEqual(keys("ENTRANCES")); expect(shared.EXITS).toEqual(keys("EXITS"));
    const hair = blocky.match(/hairColor:pick\(\[([^\]]*)\]\)/)![1].split(",").map((x) => Number(x.trim()));
    expect(shared.HAIR_COLORS).toEqual(hair);
  });
});
