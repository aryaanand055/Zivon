import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { addDays, isoDate, todayIst } from "../src/common/billing";
import { PrismaService } from "../src/prisma/prisma.service";
import { ChallengesService } from "../src/social/challenges.service";
import { withRanks } from "../src/social/progress";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 7: friends, leaderboards, challenges", () => {
  let app: INestApplication, prisma: PrismaService, ch: ChallengesService;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `94${tag}${String(n).padStart(2, "0")}`;
  const ids: string[] = [];
  let admin: request.Agent;

  const member = async (n: number, name: string, subscribe = true) => {
    const r = await admin.post("/api/people/members").send({ fullName: `${name} ${tag}`, phone: ph(n), dob: "1990-01-01", biometricConsent: true }).expect(201);
    ids.push(r.body.id);
    await prisma.credential.update({ where: { personId: r.body.id }, data: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } });
    if (subscribe) await admin.post("/api/subscriptions").send({ personId: r.body.id, startDate: isoDate(addDays(todayIst(), -30)), complimentary: true, custom: { name: `Plan ${tag}`, pricePaise: 100, durationDays: 400 } }).expect(201);
    const agent = request.agent(app.getHttpServer()); await agent.post("/api/auth/login").send({ identifier: ph(n), password: PW }).expect(200);
    return { id: r.body.id as string, agent };
  };
  const visit = (personId: string, d: Date) => prisma.attendanceSession.create({ data: { personId, checkInAt: new Date(d.getTime() + 3 * 3600_000), source: "scan", closeSource: "scan", day: d, isFirstOfDay: true, rewardEligible: true, status: "closed" } });
  const cdates = (startOff: number, endOff: number) => ({ startDate: isoDate(addDays(todayIst(), startOff)), endDate: isoDate(addDays(todayIst(), endOff)) });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
    prisma = app.get(PrismaService); ch = app.get(ChallengesService);
    const a = await prisma.person.create({ data: { kind: "staff", fullName: `Adm ${tag}`, phone: ph(1), email: `adm${tag}@test.local`, staff: { create: { role: "admin" } }, credential: { create: { passwordHash: await bcrypt.hash(PW, 4), mustChangePassword: false } } } });
    ids.push(a.id);
    admin = request.agent(app.getHttpServer()); await admin.post("/api/auth/login").send({ identifier: ph(1), password: PW }).expect(200);
  });

  afterAll(async () => {
    const pid = (await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `94${tag}` } }] }, select: { id: true } })).map((p) => p.id);
    const by = { personId: { in: pid } };
    const subs = (await prisma.subscription.findMany({ where: by, select: { id: true } })).map((s) => s.id);
    const chs = (await prisma.challenge.findMany({ where: { name: { endsWith: ` ${tag}` } }, select: { id: true } })).map((c) => c.id);
    await prisma.challengeEntry.deleteMany({ where: { challengeId: { in: chs } } }); await prisma.challenge.deleteMany({ where: { id: { in: chs } } });
    await prisma.friendship.deleteMany({ where: { OR: [{ requesterId: { in: pid } }, { addresseeId: { in: pid } }] } });
    await prisma.memberAchievement.deleteMany({ where: by }); await prisma.character.deleteMany({ where: by });
    await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.attendanceSession.deleteMany({ where: by }); await prisma.sessionUse.deleteMany({ where: { subscriptionId: { in: subs } } });
    await prisma.invoice.deleteMany({ where: { subscriptionId: { in: subs } } }).catch(() => {});
    await prisma.payment.deleteMany({ where: { subscriptionId: { in: subs } } }).catch(() => {});
    await prisma.subscriptionEvent.deleteMany({ where: { subscriptionId: { in: subs } } }).catch(() => {});
    await prisma.subscription.deleteMany({ where: by });
    await prisma.emailOutbox.deleteMany({ where: { to: { contains: tag } } }).catch(() => {});
    await prisma.auditLog.deleteMany({ where: { actorId: { in: pid } } }).catch(() => {});
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.member.deleteMany({ where: by }); await prisma.staff.deleteMany({ where: by });
    await prisma.person.deleteMany({ where: { id: { in: pid } } }).catch(() => {});
    await app.close();
  });

  it("ranks ties together", () => {
    expect(withRanks([{ value: 5 }, { value: 3 }, { value: 3 }, { value: 1 }]).map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("friend requests: search hides private profiles, request, accept, remove", async () => {
    const a = await member(2, "Alpha"), b = await member(3, "Bravo"), c = await member(4, "Charlie");
    await prisma.member.update({ where: { personId: c.id }, data: { profilePrivate: true } });
    const s = await a.agent.get("/api/me/friends/search").query({ q: `${tag}` }).expect(200);
    expect(s.body.map((x: { name: string }) => x.name)).toEqual([`Bravo ${tag}`]);
    await a.agent.get("/api/me/friends/search").query({ q: "a" }).expect(400);
    await a.agent.post("/api/me/friends/requests").send({ personId: a.id }).expect(400);
    await a.agent.post("/api/me/friends/requests").send({ personId: c.id }).expect(404);
    await a.agent.post("/api/me/friends/requests").send({ personId: b.id }).expect(200);
    await a.agent.post("/api/me/friends/requests").send({ personId: b.id }).expect(409);
    const inc = await b.agent.get("/api/me/friends").expect(200);
    expect(inc.body.incoming).toHaveLength(1);
    // Only the person asked can accept.
    await a.agent.post(`/api/me/friends/requests/${inc.body.incoming[0].friendshipId}/accept`).expect(400);
    await b.agent.post(`/api/me/friends/requests/${inc.body.incoming[0].friendshipId}/accept`).expect(200);
    expect((await a.agent.get("/api/me/friends").expect(200)).body.friends.map((f: { name: string }) => f.name)).toEqual([`Bravo ${tag}`]);
    // A stranger can't open a profile; a friend can, without private data.
    await c.agent.get(`/api/me/friends/${a.id}`).expect(404);
    const prof = await a.agent.get(`/api/me/friends/${b.id}`).expect(200);
    expect(prof.body.attendance).toBeNull(); expect(prof.body.measurements).toBeNull();
    expect(prof.body.look).toBeTruthy();
    await prisma.member.update({ where: { personId: b.id }, data: { attendanceVisibleToFriends: true } });
    expect((await a.agent.get(`/api/me/friends/${b.id}`).expect(200)).body.attendance).not.toBeNull();
    await a.agent.delete(`/api/me/friends/requests/${inc.body.incoming[0].friendshipId}`).expect(200);
    await a.agent.get(`/api/me/friends/${b.id}`).expect(404);
  });

  it("leaderboard is friends-only, needs an active membership and respects visibility", async () => {
    const a = await member(5, "Dana"), b = await member(6, "Eli"), c = await member(7, "Finn"), d = await member(8, "Gus", false), e = await member(9, "Hal");
    for (const x of [b, c, d, e]) {
      await a.agent.post("/api/me/friends/requests").send({ personId: x.id }).expect(200);
      const f = await x.agent.get("/api/me/friends").expect(200);
      await x.agent.post(`/api/me/friends/requests/${f.body.incoming[0].friendshipId}/accept`).expect(200);
    }
    await prisma.member.update({ where: { personId: c.id }, data: { leaderboardVisible: false } });
    const today = todayIst();
    await visit(a.id, today); await visit(b.id, today); await visit(b.id, addDays(today, -400)); await visit(d.id, today);
    const r = await a.agent.get("/api/me/leaderboard").query({ metric: "visits", period: "month" }).expect(200);
    const names = r.body.rows.map((x: { name: string }) => x.name.split(" ")[0]);
    expect(names).not.toContain("Gus");   // no membership
    expect(names).not.toContain("Finn");  // hidden
    expect(names).toEqual(expect.arrayContaining(["Dana", "Eli", "Hal"]));
    expect(r.body.rows.find((x: { name: string }) => x.name.startsWith("Dana")).isMe).toBe(true);
    const inMonth = r.body.rows.filter((x: { name: string }) => !x.name.startsWith("Hal"));
    expect(inMonth.every((x: { value: number }) => x.value <= 1)).toBe(true);
    // The member without a membership is told why.
    const g = await d.agent.get("/api/me/leaderboard").expect(200);
    expect(g.body.note).toMatch(/active membership/);
    await a.agent.get("/api/me/leaderboard").query({ metric: "nope" }).expect(400);
    await a.agent.get("/api/me/leaderboard").query({ metric: "streak" }).expect(200);
    await a.agent.get("/api/me/leaderboard").query({ metric: "xp", period: "week" }).expect(200);
  });

  it("challenges: admin only, locked after start, join before start only, settled once", async () => {
    const a = await member(10, "Ivy"), b = await member(11, "Jon"), none = await member(12, "Kai", false);
    await a.agent.post("/api/challenges").send({}).expect(403);
    const body = { name: `Spring push ${tag}`, metric: "visits", target: 1, ...cdates(2, 9), rewardXp: 50, rewardCoins: 20 };
    await admin.post("/api/challenges").send({ ...body, rewardXp: 0, rewardCoins: 0 }).expect(400);
    await admin.post("/api/challenges").send({ ...body, endDate: body.startDate.replace(/-\d\d$/, "-01") > body.startDate ? body.startDate : cdates(0, -1).endDate }).expect(400);
    const created = (await admin.post("/api/challenges").send(body).expect(201)).body;
    expect(created.state).toBe("upcoming");
    await admin.patch(`/api/challenges/${created.id}`).send({ target: 3 }).expect(200); // still editable
    const list = await a.agent.get("/api/me/challenges").expect(200);
    expect(list.body.items.find((x: { id: string }) => x.id === created.id).canJoin).toBe(true);
    await none.agent.post(`/api/me/challenges/${created.id}/join`).expect(400);
    await a.agent.post(`/api/me/challenges/${created.id}/join`).expect(200);
    await b.agent.post(`/api/me/challenges/${created.id}/join`).expect(200);
    await b.agent.post(`/api/me/challenges/${created.id}/leave`).expect(200);
    expect((await admin.get(`/api/challenges/${created.id}`).expect(200)).body.participants).toBe(1);

    // Start it (move the dates into the past) -> locked, join refused.
    const start = addDays(todayIst(), -3), end = addDays(todayIst(), -1);
    await prisma.challenge.update({ where: { id: created.id }, data: { target: 2, startDate: start, endDate: addDays(todayIst(), 3) } });
    await admin.patch(`/api/challenges/${created.id}`).send({ target: 5 }).expect(409);
    await admin.patch(`/api/challenges/${created.id}`).send({ name: `Spring push ${tag}` }).expect(200);
    await b.agent.post(`/api/me/challenges/${created.id}/join`).expect(409);
    await a.agent.post(`/api/me/challenges/${created.id}/leave`).expect(409);

    // Two visits in the window, then it ends and pays out once.
    await visit(a.id, start); await visit(a.id, end);
    const live = await a.agent.get(`/api/me/challenges/${created.id}`).expect(200);
    expect(live.body.myValue).toBe(2);
    await prisma.challenge.update({ where: { id: created.id }, data: { endDate: end } });
    expect(await ch.settleDue()).toBeGreaterThanOrEqual(1);
    expect(await ch.settleDue()).toBe(0);
    const paid = await prisma.rewardLedger.groupBy({ by: ["kind"], where: { personId: a.id, key: `challenge:${created.id}` }, _sum: { amount: true } });
    expect(paid.map((p) => [p.kind, p._sum.amount]).sort()).toEqual([["coin", 20], ["xp", 50]]);
    const total = (await prisma.rewardLedger.aggregate({ where: { personId: a.id, kind: "coin" }, _sum: { amount: true } }))._sum.amount ?? 0;
    expect((await prisma.memberStats.findUnique({ where: { personId: a.id } }))?.coinBalance).toBe(total);
    expect((await a.agent.get(`/api/me/challenges/${created.id}`).expect(200)).body.rewarded).toBe(true);
    await admin.post(`/api/challenges/${created.id}/cancel`).expect(409);
  });

  it("a cancelled challenge disappears for members and pays nothing", async () => {
    const a = await member(13, "Lea");
    const c = (await admin.post("/api/challenges").send({ name: `Cancel me ${tag}`, metric: "xp", target: 10, ...cdates(5, 12), rewardXp: 10, rewardCoins: 0 }).expect(201)).body;
    await a.agent.post(`/api/me/challenges/${c.id}/join`).expect(200);
    await admin.post(`/api/challenges/${c.id}/cancel`).expect(200);
    await a.agent.get(`/api/me/challenges/${c.id}`).expect(404);
    expect((await a.agent.get("/api/me/challenges").expect(200)).body.items.some((x: { id: string }) => x.id === c.id)).toBe(false);
  });
});
