import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { financialYear, gstSplit, invoiceNumber } from "../common/billing";
import { nextCounter } from "../common/counter";
import { Prisma } from "../generated/prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";

type Tx = Prisma.TransactionClient;
const orderNo = (n: number) => `M-${String(n).padStart(4, "0")}`;

const money = z.number().int().min(0).max(10_000_000);
export const variantSchema = z.object({
  sku: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/, "SKU can use letters, numbers, dot, dash and underscore"),
  label: z.string().trim().min(1).max(60),
  pricePaise: money,
  coinPrice: z.number().int().min(1).max(1_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(100_000).optional(),
  lowStockAt: z.number().int().min(0).max(1000).optional(),
});
export const productSchema = z.object({
  name: z.string().trim().min(2).max(80), description: z.string().trim().max(400).nullable().optional(),
  variants: z.array(variantSchema).min(1).max(40),
});
export const productPatch = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().trim().max(400).nullable().optional(), active: z.boolean().optional() });
export const variantPatch = variantSchema.omit({ stock: true }).partial().extend({ active: z.boolean().optional() });
export const stockSchema = z.object({ delta: z.number().int().min(-100_000).max(100_000).refine((n) => n !== 0, "Change can't be zero"), kind: z.enum(["restock", "adjust"]), note: z.string().trim().max(200).optional() });
export const saleSchema = z.object({
  personId: z.string().uuid(),
  items: z.array(z.object({ variantId: z.string().uuid(), qty: z.number().int().min(1).max(50) })).min(1).max(20),
  method: z.enum(["cash", "upi", "card", "credit_card", "debit_card", "bank", "other"]),
  reference: z.string().trim().max(100).optional(),
});
export const statusSchema = z.object({ status: z.enum(["preparing", "ready", "collected"]) });
export const cancelSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export const ordersQuery = z.object({ status: z.enum(["created", "preparing", "ready", "collected", "cancelled"]).optional(), kind: z.enum(["coins", "cash"]).optional(), personId: z.string().uuid().optional() });

const NEXT: Record<string, string[]> = { created: ["preparing", "ready", "collected"], preparing: ["ready", "collected"], ready: ["collected"] };

@Injectable()
export class MerchService {
  constructor(private prisma: PrismaService, private audit: AuditService, private settings: SettingsService, private notes: NotificationsService) {}

  // ---------- catalogue (admin) ----------
  products() {
    return this.prisma.merchProduct.findMany({ include: { variants: { orderBy: { createdAt: "asc" } } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  }

  async createProduct(b: z.infer<typeof productSchema>, actor: string, ip?: string) {
    const skus = b.variants.map((v) => v.sku.toUpperCase());
    if (new Set(skus).size !== skus.length) throw new BadRequestException({ code: "DUPLICATE_SKU", message: "Two variants share a SKU" });
    await this.assertSkusFree(skus);
    const max = await this.prisma.merchProduct.aggregate({ _max: { sortOrder: true } });
    const p = await this.prisma.$transaction(async (tx) => {
      const prod = await tx.merchProduct.create({
        data: { name: b.name, description: b.description ?? null, sortOrder: (max._max.sortOrder ?? 0) + 1,
          variants: { create: b.variants.map((v) => ({ sku: v.sku.toUpperCase(), label: v.label, pricePaise: v.pricePaise, coinPrice: v.coinPrice ?? null, stock: v.stock ?? 0, lowStockAt: v.lowStockAt ?? 3 })) } },
        include: { variants: true },
      });
      for (const v of prod.variants) if (v.stock > 0) await tx.merchStockMove.create({ data: { variantId: v.id, delta: v.stock, kind: "restock", note: "Opening stock", staffId: actor } });
      return prod;
    });
    await this.audit.log({ actorId: actor, action: "merch.product_create", entityType: "merch_product", entityId: p.id, after: { name: b.name, variants: skus }, ip });
    return p;
  }

  private async assertSkusFree(skus: string[], exceptId?: string) {
    const taken = await this.prisma.merchVariant.findFirst({ where: { sku: { in: skus }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    if (taken) throw new ConflictException({ code: "SKU_TAKEN", message: `SKU ${taken.sku} is already used` });
  }

  async updateProduct(id: string, b: z.infer<typeof productPatch>, actor: string, ip?: string) {
    const p = await this.prisma.merchProduct.update({ where: { id }, data: b }).catch(() => { throw new NotFoundException({ code: "NOT_FOUND", message: "Product not found" }); });
    await this.audit.log({ actorId: actor, action: "merch.product_update", entityType: "merch_product", entityId: id, after: b, ip });
    return p;
  }

  async addVariant(productId: string, b: z.infer<typeof variantSchema>, actor: string, ip?: string) {
    if (!(await this.prisma.merchProduct.findUnique({ where: { id: productId } }))) throw new NotFoundException({ code: "NOT_FOUND", message: "Product not found" });
    await this.assertSkusFree([b.sku.toUpperCase()]);
    const v = await this.prisma.$transaction(async (tx) => {
      const v = await tx.merchVariant.create({ data: { productId, sku: b.sku.toUpperCase(), label: b.label, pricePaise: b.pricePaise, coinPrice: b.coinPrice ?? null, stock: b.stock ?? 0, lowStockAt: b.lowStockAt ?? 3 } });
      if (v.stock > 0) await tx.merchStockMove.create({ data: { variantId: v.id, delta: v.stock, kind: "restock", note: "Opening stock", staffId: actor } });
      return v;
    });
    await this.audit.log({ actorId: actor, action: "merch.variant_create", entityType: "merch_variant", entityId: v.id, after: { sku: v.sku }, ip });
    return v;
  }

  async updateVariant(id: string, b: z.infer<typeof variantPatch>, actor: string, ip?: string) {
    const before = await this.prisma.merchVariant.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Variant not found" });
    if (b.sku) { b.sku = b.sku.toUpperCase(); await this.assertSkusFree([b.sku], id); }
    // Old orders keep their own snapshot of name and price, so editing is safe.
    const v = await this.prisma.merchVariant.update({ where: { id }, data: b });
    await this.audit.log({ actorId: actor, action: "merch.variant_update", entityType: "merch_variant", entityId: id, before: { pricePaise: before.pricePaise, coinPrice: before.coinPrice, active: before.active }, after: b, ip });
    return v;
  }

  /** Receive stock or correct a count. History is append-only; stock can't go below zero. */
  async adjustStock(variantId: string, b: z.infer<typeof stockSchema>, actor: string, ip?: string) {
    const v = await this.prisma.$transaction(async (tx) => {
      const r = await tx.merchVariant.updateMany({ where: { id: variantId, stock: { gte: b.delta < 0 ? -b.delta : 0 } }, data: { stock: { increment: b.delta } } });
      if (r.count === 0) {
        if (!(await tx.merchVariant.findUnique({ where: { id: variantId } }))) throw new NotFoundException({ code: "NOT_FOUND", message: "Variant not found" });
        throw new BadRequestException({ code: "STOCK_NEGATIVE", message: "That would take stock below zero" });
      }
      await tx.merchStockMove.create({ data: { variantId, delta: b.delta, kind: b.kind, note: b.note, staffId: actor } });
      return tx.merchVariant.findUniqueOrThrow({ where: { id: variantId } });
    });
    await this.audit.log({ actorId: actor, action: "merch.stock_adjust", entityType: "merch_variant", entityId: variantId, after: b, ip });
    return v;
  }

  movements(variantId: string) {
    return this.prisma.merchStockMove.findMany({ where: { variantId }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  async lowStock() {
    const rows = await this.prisma.merchVariant.findMany({ where: { active: true, product: { active: true } }, include: { product: { select: { name: true } } } });
    return rows.filter((v) => v.stock <= v.lowStockAt).map((v) => ({ id: v.id, product: v.product.name, label: v.label, sku: v.sku, stock: v.stock, lowStockAt: v.lowStockAt }));
  }

  // ---------- orders (admin) ----------
  async orders(f: z.infer<typeof ordersQuery>) {
    const rows = await this.prisma.merchOrder.findMany({
      where: { ...(f.status ? { status: f.status } : {}), ...(f.kind ? { kind: f.kind } : {}), ...(f.personId ? { personId: f.personId } : {}) },
      include: { lines: true, person: { select: { id: true, fullName: true, phone: true, member: { select: { memberCode: true } } } }, payment: { select: { id: true, status: true, method: true, invoice: { select: { invoiceNumber: true } } } } },
      orderBy: { createdAt: "desc" }, take: 200,
    });
    return rows.map((o) => ({ ...o, label: orderNo(o.number) }));
  }

  async setStatus(id: string, status: "preparing" | "ready" | "collected", actor: string, ip?: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM merch_order WHERE id = ${id}::uuid FOR UPDATE`;
      const o = await tx.merchOrder.findUnique({ where: { id }, include: { lines: true } });
      if (!o) throw new NotFoundException({ code: "NOT_FOUND", message: "Order not found" });
      if (!NEXT[o.status]?.includes(status)) throw new BadRequestException({ code: "BAD_STATUS", message: `An order that is ${o.status} can't be set to ${status}` });
      const done = await tx.merchOrder.update({ where: { id }, data: { status, ...(status === "ready" ? { readyAt: new Date() } : {}), ...(status === "collected" ? { closedAt: new Date() } : {}) } });
      if (status === "ready")
        await this.notes.notify({ personId: o.personId, type: "merch", link: "/member/rewards?tab=orders", dedupeKey: `merch-ready:${id}`, title: `${o.lines[0]?.name ?? "Your order"} is ready`, body: `Order ${orderNo(o.number)} is waiting at the front desk.` }, tx);
      return done;
    });
    await this.audit.log({ actorId: actor, action: "merch.order_status", entityType: "merch_order", entityId: id, after: { status }, ip });
    return out;
  }

  async cancel(id: string, reason: string, actor: string, ip?: string) {
    await this.prisma.$transaction((tx) => this.cancelOrderTx(tx, id, reason, actor, false));
    await this.audit.log({ actorId: actor, action: "merch.order_cancel", entityType: "merch_order", entityId: id, after: { reason }, ip });
    return { ok: true };
  }

  /** Puts stock back and returns coins. Used by staff cancel (before collection) and by voiding a cash sale (after). */
  async cancelOrderTx(tx: Tx, id: string, reason: string, actor: string, allowCollected = true) {
    await tx.$queryRaw`SELECT id FROM merch_order WHERE id = ${id}::uuid FOR UPDATE`;
    const o = await tx.merchOrder.findUnique({ where: { id }, include: { lines: true } });
    if (!o) throw new NotFoundException({ code: "NOT_FOUND", message: "Order not found" });
    if (o.status === "cancelled") return o;
    if (o.status === "collected" && !allowCollected) throw new BadRequestException({ code: "COLLECTED", message: "This order was already collected" });
    for (const l of o.lines) {
      await tx.merchVariant.update({ where: { id: l.variantId }, data: { stock: { increment: l.qty } } });
      await tx.merchStockMove.create({ data: { variantId: l.variantId, delta: l.qty, kind: o.kind === "coins" ? "release" : "void", note: `${orderNo(o.number)} cancelled`, orderId: id, staffId: actor } });
    }
    if (o.coins > 0) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"rewards:" + o.personId}))`;
      await tx.rewardLedger.create({ data: { personId: o.personId, kind: "coin", amount: o.coins, key: `merch-refund:${id}`, reasonCode: "restore", note: `${orderNo(o.number)} cancelled`, createdBy: actor } });
      const sum = await tx.rewardLedger.aggregate({ where: { personId: o.personId, kind: "coin" }, _sum: { amount: true } });
      await tx.memberStats.updateMany({ where: { personId: o.personId }, data: { coinBalance: sum._sum.amount ?? 0 } });
    }
    const done = await tx.merchOrder.update({ where: { id }, data: { status: "cancelled", closedAt: new Date(), cancelReason: reason } });
    await this.notes.notify({ personId: o.personId, type: "merch", link: "/member/rewards?tab=orders", dedupeKey: `merch-cancel:${id}`, title: `Order ${orderNo(o.number)} was cancelled`, body: o.coins > 0 ? `${o.coins} coins were returned to you.` : "The front desk can tell you more." }, tx);
    return done;
  }

  // ---------- B20 Record sale: order + payment + GST receipt in one step ----------
  async recordSale(b: z.infer<typeof saleSchema>, actor: string, ip?: string) {
    const cfg = await this.settings.all();
    const person = await this.prisma.person.findUnique({ where: { id: b.personId }, include: { member: true } });
    if (!person || person.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    const merged = new Map<string, number>();
    for (const i of b.items) merged.set(i.variantId, (merged.get(i.variantId) ?? 0) + i.qty);
    const out = await this.prisma.$transaction(async (tx) => {
      const variants = await tx.merchVariant.findMany({ where: { id: { in: [...merged.keys()] } }, include: { product: true } });
      if (variants.length !== merged.size) throw new NotFoundException({ code: "NOT_FOUND", message: "An item in the sale doesn't exist" });
      let total = 0;
      const lines = variants.map((v) => {
        if (!v.active || !v.product.active) throw new BadRequestException({ code: "INACTIVE", message: `${v.product.name} (${v.label}) is switched off` });
        const qty = merged.get(v.id)!; total += v.pricePaise * qty;
        return { variantId: v.id, name: `${v.product.name} (${v.label})`, qty, unitPaise: v.pricePaise, unitCoins: 0 };
      });
      if (total <= 0) throw new BadRequestException({ code: "NOTHING_DUE", message: "The total is zero, so there is nothing to record" });
      const order = await tx.merchOrder.create({ data: { number: await nextCounter(tx, "merch_order"), personId: b.personId, kind: "cash", status: "collected", totalPaise: total, createdBy: actor, closedAt: new Date(), lines: { create: lines } } });
      await this.takeStock(tx, lines, order.id, "sale", actor);
      const payment = await tx.payment.create({ data: { merchOrderId: order.id, amountPaise: total, method: b.method, reference: b.reference, receivedAt: new Date(), recordedBy: actor } });
      const now = new Date(); const fy = financialYear(now);
      const seq = await nextCounter(tx, `invoice:${fy}`);
      const rate = cfg.gst_rate_default_bp as number;
      const invoice = await tx.invoice.create({ data: { paymentId: payment.id, invoiceNumber: invoiceNumber(fy, seq), fy, seq, issuedAt: now, gstin: cfg.gstin as string, sac: ((cfg.merch_hsn as string) || ""), gstRateBp: rate, ...gstSplit(total, rate) } });
      if (person.email) await tx.emailOutbox.create({ data: { to: person.email, template: "invoice_issued", payloadJson: { invoiceNumber: invoice.invoiceNumber, paymentId: payment.id, name: person.fullName } } });
      await this.notes.notify({ personId: b.personId, type: "payment", email: false, link: "/member/membership", dedupeKey: `payment:${payment.id}`, title: `Payment of ₹${(total / 100).toLocaleString("en-IN")} received`, body: `Receipt ${invoice.invoiceNumber} for merchandise.` }, tx);
      return { order, payment, invoice };
    });
    await this.audit.log({ actorId: actor, action: "merch.sale", entityType: "merch_order", entityId: out.order.id, after: { totalPaise: out.order.totalPaise, method: b.method, invoice: out.invoice.invoiceNumber }, ip });
    return { orderId: out.order.id, label: orderNo(out.order.number), paymentId: out.payment.id, invoiceNumber: out.invoice.invoiceNumber, totalPaise: out.order.totalPaise, gstinMissing: !cfg.gstin, hsnMissing: !cfg.merch_hsn };
  }

  /** Atomic stock decrement: fails cleanly if someone else took the last unit. */
  private async takeStock(tx: Tx, lines: { variantId: string; qty: number; name: string }[], orderId: string, kind: "sale" | "reserve", actor: string | null) {
    for (const l of lines) {
      const r = await tx.merchVariant.updateMany({ where: { id: l.variantId, stock: { gte: l.qty } }, data: { stock: { decrement: l.qty } } });
      if (r.count === 0) throw new ConflictException({ code: "OUT_OF_STOCK", message: `Not enough stock for ${l.name}` });
      await tx.merchStockMove.create({ data: { variantId: l.variantId, delta: -l.qty, kind, orderId, staffId: actor } });
    }
  }

  // ---------- member side (A13, A15) ----------
  async catalogue(personId: string) {
    const [products, stats] = await Promise.all([
      this.prisma.merchProduct.findMany({ where: { active: true }, include: { variants: { where: { active: true }, orderBy: { createdAt: "asc" } } }, orderBy: [{ sortOrder: "asc" }] }),
      this.prisma.memberStats.findUnique({ where: { personId } }),
    ]);
    const coins = stats?.coinBalance ?? 0;
    return {
      coins,
      products: products.filter((p) => p.variants.length).map((p) => ({
        id: p.id, name: p.name, description: p.description,
        variants: p.variants.map((v) => ({
          id: v.id, label: v.label, pricePaise: v.pricePaise, coinPrice: v.coinPrice, inStock: v.stock > 0, lowStock: v.stock > 0 && v.stock <= v.lowStockAt,
          canRedeem: v.coinPrice != null && v.stock > 0 && coins >= v.coinPrice, tooExpensive: v.coinPrice != null && v.stock > 0 && coins < v.coinPrice,
        })),
      })),
    };
  }

  async redeem(personId: string, variantId: string, ip?: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      // Same lock as the rewards engine and the digital store.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"rewards:" + personId}))`;
      const v = await tx.merchVariant.findUnique({ where: { id: variantId }, include: { product: true } });
      if (!v || !v.active || !v.product.active || v.coinPrice == null) throw new NotFoundException({ code: "NOT_FOUND", message: "That item can't be redeemed with coins" });
      const sums = await tx.rewardLedger.aggregate({ where: { personId, kind: "coin" }, _sum: { amount: true } });
      const balance = sums._sum.amount ?? 0;
      if (balance < v.coinPrice) throw new BadRequestException({ code: "NOT_ENOUGH_COINS", message: `You need ${v.coinPrice - balance} more coins` });
      const name = `${v.product.name} (${v.label})`;
      const order = await tx.merchOrder.create({ data: { number: await nextCounter(tx, "merch_order"), personId, kind: "coins", coins: v.coinPrice, createdBy: personId, lines: { create: [{ variantId: v.id, name, qty: 1, unitPaise: v.pricePaise, unitCoins: v.coinPrice }] } } });
      await this.takeStock(tx, [{ variantId: v.id, qty: 1, name }], order.id, "reserve", null);
      await tx.rewardLedger.create({ data: { personId, kind: "coin", amount: -v.coinPrice, key: `merch:${order.id}`, reasonCode: "purchase", note: name } });
      await tx.memberStats.updateMany({ where: { personId }, data: { coinBalance: balance - v.coinPrice } });
      return { orderId: order.id, label: orderNo(order.number), item: name, coinsLeft: balance - v.coinPrice };
    });
    await this.audit.log({ actorId: personId, action: "merch.redeem", entityType: "merch_order", entityId: out.orderId, after: out, ip });
    return out;
  }

  /** A15: merchandise orders and digital-store purchases, newest first. */
  async myOrders(personId: string) {
    const [orders, store] = await Promise.all([
      this.prisma.merchOrder.findMany({ where: { personId }, include: { lines: true, payment: { select: { id: true, status: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
      this.prisma.storePurchase.findMany({ where: { personId }, include: { item: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    ]);
    const rows = [
      ...orders.map((o) => ({ id: o.id, kind: "merch" as const, label: orderNo(o.number), title: o.lines.map((l) => l.name).join(", "), status: o.status as string, coins: o.coins, paidPaise: o.kind === "cash" ? o.totalPaise : 0, at: o.createdAt, cancelReason: o.cancelReason, paymentId: o.payment && o.payment.status === "recorded" ? o.payment.id : null })),
      ...store.map((s) => ({ id: s.id, kind: "store" as const, label: "Digital", title: s.item.name, status: "collected", coins: s.coins, paidPaise: 0, at: s.createdAt, cancelReason: null, paymentId: null })),
    ];
    return rows.sort((a, b) => b.at.getTime() - a.at.getTime());
  }
}
