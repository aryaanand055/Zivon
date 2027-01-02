import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";
const PW = `Aa1-${randomBytes(6).toString("hex")}`;

describe("Phase 8: merchandise", () => {
  let app: INestApplication, prisma: PrismaService, admin: request.Agent, trainer: request.Agent;
  const tag = Date.now().toString().slice(-6);
  const ph = (n: number) => `94${tag}${String(n).padStart(2, "0")}`;
  const ids: string[] = [];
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
  const stockOf = async (id: string) => (await prisma.merchVariant.findUniqueOrThrow({ where: { id } })).stock;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
    prisma = app.get(PrismaService);
    admin = await staff("adm", "admin", 1); trainer = await staff("trn", "trainer", 2);
    await prisma.studioSetting.upsert({ where: { key: "gstin" }, create: { key: "gstin", valueJson: "33ABCDE1234F1Z5" }, update: {} }).catch(() => {});
  });
  afterAll(async () => {
    const pid = (await prisma.person.findMany({ where: { OR: [{ id: { in: ids } }, { phone: { startsWith: `94${tag}` } }] }, select: { id: true } })).map((p) => p.id);
    const by = { personId: { in: pid } };
    const orders = (await prisma.merchOrder.findMany({ where: by, select: { id: true } })).map((o) => o.id);
    const pays = (await prisma.payment.findMany({ where: { merchOrderId: { in: orders } }, select: { id: true } })).map((p) => p.id);
    await prisma.invoice.deleteMany({ where: { paymentId: { in: pays } } }); await prisma.payment.deleteMany({ where: { id: { in: pays } } });
    await prisma.merchOrderLine.deleteMany({ where: { orderId: { in: orders } } }); await prisma.merchOrder.deleteMany({ where: { id: { in: orders } } });
    const vs = (await prisma.merchVariant.findMany({ where: { sku: { startsWith: `T${tag}` } }, select: { id: true } })).map((v) => v.id);
    await prisma.merchStockMove.deleteMany({ where: { variantId: { in: vs } } }); await prisma.merchVariant.deleteMany({ where: { id: { in: vs } } });
    await prisma.merchProduct.deleteMany({ where: { name: { endsWith: ` ${tag}` } } });
    await prisma.rewardLedger.deleteMany({ where: by }); await prisma.memberStats.deleteMany({ where: by });
    await prisma.notification.deleteMany({ where: by }); await prisma.notificationPref.deleteMany({ where: by });
    await prisma.emailOutbox.deleteMany({ where: { to: { endsWith: `${tag}@test.local` } } });
    await prisma.refreshToken.deleteMany({ where: by }); await prisma.credential.deleteMany({ where: by });
    await prisma.staff.deleteMany({ where: by }); await prisma.member.deleteMany({ where: by }); await prisma.person.deleteMany({ where: { id: { in: pid } } });
    await app.close();
  });

  let M: string, S: string, L: string;
  it("admin creates a product with variants; trainers can't", async () => {
    const body = { name: `Tee ${tag}`, variants: [
      { sku: `T${tag}-M`, label: "M / Black", pricePaise: 59900, stock: 2 },
      { sku: `T${tag}-L`, label: "L / Black", pricePaise: 59900, stock: 5 }] };
    await trainer.post("/api/merch/products").send(body).expect(403);
    const r = await admin.post("/api/merch/products").send(body).expect(201);
    [M, L] = [r.body.variants.find((v: any) => v.label.startsWith("M")).id, r.body.variants.find((v: any) => v.label.startsWith("L")).id];
    await admin.post("/api/merch/products").send({ name: `Dup ${tag}`, variants: [{ sku: `t${tag}-m`, label: "x", pricePaise: 100 }] }).expect(409);
    const moves = await admin.get(`/api/merch/variants/${M}/movements`).expect(200);
    expect(moves.body[0]).toMatchObject({ delta: 2, kind: "restock" });
  });

  it("stock can be added and corrected but never goes below zero", async () => {
    await admin.post(`/api/merch/variants/${L}/stock`).send({ delta: -6, kind: "adjust" }).expect(400);
    await admin.post(`/api/merch/variants/${L}/stock`).send({ delta: 3, kind: "restock", note: "delivery" }).expect(200);
    expect(await stockOf(L)).toBe(8);
  });

  it("members see the shelf with cash prices only; coin redemption is gone", async () => {
    const m = await member(10);
    const cat = await m.agent.get("/api/me/merch").expect(200);
    expect(cat.body.coins).toBeUndefined();
    const v = cat.body.products.flatMap((p: any) => p.variants).find((x: any) => x.id === L);
    expect(v).toMatchObject({ pricePaise: 59900, inStock: true });
    expect(v.coinPrice).toBeUndefined();
    await m.agent.post(`/api/me/merch/${L}/redeem`).expect(404);
  });

  it("Record sale makes order, payment and GST receipt in one step; void puts stock back", async () => {
    const m = await member(14);
    const before = await stockOf(L);
    await trainer.post("/api/merch/sales").send({ personId: m.id, items: [{ variantId: L, qty: 1 }], method: "cash" }).expect(403);
    await admin.post("/api/merch/sales").send({ personId: m.id, items: [{ variantId: L, qty: 50 }], method: "cash" }).expect(409);
    const r = await admin.post("/api/merch/sales").send({ personId: m.id, items: [{ variantId: L, qty: 2 }], method: "upi", reference: "ref1" }).expect(201);
    expect(r.body.totalPaise).toBe(119800); expect(r.body.invoiceNumber).toMatch(/^ZIV-\d{4}-\d{2}-\d{5}$/);
    expect(await stockOf(L)).toBe(before - 2);
    const inv = await prisma.invoice.findFirstOrThrow({ where: { paymentId: r.body.paymentId } });
    expect(inv.taxablePaise + inv.cgstPaise + inv.sgstPaise).toBe(119800);
    const pdf = await admin.get(`/api/payments/${r.body.paymentId}/invoice.pdf`).expect(200);
    expect(pdf.headers["content-type"]).toContain("pdf");
    await m.agent.get(`/api/me/invoices/${r.body.paymentId}.pdf`).catch(() => {});
    const list = await admin.get(`/api/payments?personId=${m.id}`).expect(200);
    expect(list.body[0].subscription.packageName).toContain("Merchandise");
    await admin.post(`/api/payments/${r.body.paymentId}/refund`).send({ amountPaise: 100, reason: "nope" }).expect(400);
    await admin.post(`/api/payments/${r.body.paymentId}/void`).send({ reason: "typed wrong member" }).expect(200);
    expect(await stockOf(L)).toBe(before);
    expect((await prisma.merchOrder.findUniqueOrThrow({ where: { id: r.body.orderId } })).status).toBe("cancelled");
  });

  it("low stock list names variants at or under their threshold", async () => {
    await prisma.merchVariant.update({ where: { id: M }, data: { stock: 1 } });
    const r = await admin.get("/api/merch/low-stock").expect(200);
    expect(r.body.map((x: any) => x.id)).toContain(M);
  });
});
