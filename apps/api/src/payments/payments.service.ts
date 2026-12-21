import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { Role } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { financialYear, gstSplit, invoiceNumber, netPaid } from "../common/billing";
import { nextCounter } from "../common/counter";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { NotificationsService } from "../notifications/notifications.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { MerchService } from "../merch/merch.service";
import { InvoiceData, renderInvoice } from "./invoice-pdf";

export const recordSchema = z.object({
  subscriptionId: z.string().uuid(),
  amountPaise: z.number().int().min(1).max(10_000_000, "That is over ₹1,00,000. Check for an extra digit."),
  method: z.enum(["cash", "upi", "card", "bank", "other"]),
  reference: z.string().trim().max(100).optional(),
  receivedAt: z.string().datetime().optional(),
});
export const voidSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export const refundSchema = z.object({ amountPaise: z.number().int().min(1), reason: z.string().trim().min(3).max(300), notes: z.string().trim().max(500).optional() });
export const listSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  method: z.enum(["cash", "upi", "card", "bank", "other"]).optional(), status: z.enum(["recorded", "voided"]).optional(), personId: z.string().uuid().optional(),
});
type Actor = { id: string; role: Role };

@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private settings: SettingsService, private subs: SubscriptionsService, private notes: NotificationsService, private merch: MerchService) {}

  async record(input: z.infer<typeof recordSchema>, actor: Actor, ip?: string) {
    const cfg = await this.settings.all();
    const received = input.receivedAt ? new Date(input.receivedAt) : new Date();
    if (received.getTime() > Date.now() + 60_000) throw new BadRequestException({ code: "VALIDATION", message: "Payment date can't be in the future" });

    const result = await this.prisma.$transaction(async (tx) => {
      // Lock the subscription so two desks can't overpay at the same moment.
      await tx.$queryRaw`SELECT id FROM subscription WHERE id = ${input.subscriptionId}::uuid FOR UPDATE`;
      const sub = await tx.subscription.findUnique({ where: { id: input.subscriptionId }, include: { payments: { include: { refunds: true } }, person: true } });
      if (!sub) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
      if (actor.role === "TRAINER" && sub.trainerId !== actor.id && sub.createdBy !== actor.id) throw new ForbiddenException({ code: "FORBIDDEN", message: "Not your client" });
      if (sub.status === "cancelled") throw new BadRequestException({ code: "CANCELLED", message: "This membership is cancelled" });
      if (sub.priceFinalPaise === 0) throw new BadRequestException({ code: "NOTHING_DUE", message: "This membership is free, so there is nothing to pay" });
      const balance = sub.priceFinalPaise - sub.writtenOffPaise - netPaid(sub.payments);
      if (input.amountPaise > balance) throw new BadRequestException({ code: "OVERPAYMENT", message: `Amount is more than the balance due (${balance / 100})` });

      const payment = await tx.payment.create({
        data: { subscriptionId: sub.id, amountPaise: input.amountPaise, method: input.method, reference: input.reference, receivedAt: received, recordedBy: actor.id },
      });
      const now = new Date();
      const fy = financialYear(now);
      const seq = await nextCounter(tx, `invoice:${fy}`);
      const split = gstSplit(input.amountPaise, sub.gstRateBp);
      const invoice = await tx.invoice.create({
        data: { paymentId: payment.id, invoiceNumber: invoiceNumber(fy, seq), fy, seq, issuedAt: now, gstin: cfg.gstin as string, sac: cfg.sac_code as string, gstRateBp: sub.gstRateBp, ...split },
      });
      const status = await this.subs.activateIfPaid(tx, sub.id, actor.id);
      if (sub.person.email)
        await tx.emailOutbox.create({ data: { to: sub.person.email, template: "invoice_issued", payloadJson: { invoiceNumber: invoice.invoiceNumber, paymentId: payment.id, name: sub.person.fullName, amountPaise: input.amountPaise } } });
      await this.notes.notify({
        personId: sub.personId, type: "payment", email: false, link: "/member/membership", dedupeKey: `payment:${payment.id}`,
        title: `Payment of ₹${(input.amountPaise / 100).toLocaleString("en-IN")} received`, body: `Receipt ${invoice.invoiceNumber} for ${sub.packageName}.`,
      }, tx);
      if (status === "active" && sub.status === "pending")
        await this.notes.notify({ personId: sub.personId, type: "membership", link: "/member/membership", dedupeKey: `activated:${sub.id}`, title: `${sub.packageName} is active`, body: sub.endDate ? `Valid until ${sub.endDate.toISOString().slice(0, 10)}.` : undefined }, tx);
      return { payment, invoice, subscriptionStatus: status, balanceDuePaise: balance - input.amountPaise };
    });
    await this.audit.log({ actorId: actor.id, action: "payment.record", entityType: "payment", entityId: result.payment.id, after: { subscriptionId: input.subscriptionId, amountPaise: input.amountPaise, method: input.method, invoice: result.invoice.invoiceNumber }, ip });
    return { ...result, gstinMissing: !(await this.settings.get("gstin")) };
  }

  /** Voids a payment: the row stays visible, the invoice number is kept (PDF is stamped VOID). */
  async void(id: string, reason: string, actor: Actor, ip?: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findUnique({ where: { id }, include: { refunds: true } });
      if (!p) throw new NotFoundException({ code: "NOT_FOUND", message: "Payment not found" });
      if (p.subscriptionId) await tx.$queryRaw`SELECT id FROM subscription WHERE id = ${p.subscriptionId}::uuid FOR UPDATE`;
      if (p.status === "voided") throw new BadRequestException({ code: "ALREADY_VOIDED", message: "Already voided" });
      if (p.refunds.length) throw new BadRequestException({ code: "HAS_REFUND", message: "A refunded payment can't be voided" });
      await tx.payment.update({ where: { id }, data: { status: "voided", voidedReason: reason, voidedBy: actor.id, voidedAt: new Date() } });
      // A merchandise sale: voiding it cancels the order and puts the stock back.
      if (!p.subscriptionId) {
        await this.merch.cancelOrderTx(tx, p.merchOrderId!, `Payment voided: ${reason}`, actor.id);
        return { id, status: "voided", membershipBackToPending: false };
      }
      // If paid money falls below half again, an activated membership goes back to pending.
      const sub = await tx.subscription.findUniqueOrThrow({ where: { id: p.subscriptionId }, include: { payments: { include: { refunds: true } } } });
      let reverted = false;
      if (["active", "scheduled"].includes(sub.status) && !sub.isComplimentary && netPaid(sub.payments) < Math.ceil(sub.priceFinalPaise / 2)) {
        await tx.subscription.update({ where: { id: sub.id }, data: { status: "pending" } });
        await tx.subscriptionEvent.create({ data: { subscriptionId: sub.id, action: "deactivated_by_void", reason, staffId: actor.id, beforeJson: { status: sub.status }, afterJson: { status: "pending" } } });
        reverted = true;
      }
      return { id, status: "voided", membershipBackToPending: reverted };
    });
    await this.audit.log({ actorId: actor.id, action: "payment.void", entityType: "payment", entityId: id, after: { reason }, ip });
    return out;
  }

  /** Any refund, full or partial, cancels the linked membership. Money goes back outside the app. */
  async refund(id: string, input: z.infer<typeof refundSchema>, actor: Actor, ip?: string) {
    const out = await this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findUnique({ where: { id }, include: { refunds: true } });
      if (!p) throw new NotFoundException({ code: "NOT_FOUND", message: "Payment not found" });
      if (!p.subscriptionId) throw new BadRequestException({ code: "MERCH_REFUND", message: "A merchandise sale can't be refunded here. Void the payment instead; the order is cancelled and the stock goes back." });
      await tx.$queryRaw`SELECT id FROM subscription WHERE id = ${p.subscriptionId}::uuid FOR UPDATE`;
      if (p.status !== "recorded") throw new BadRequestException({ code: "VOIDED", message: "A voided payment can't be refunded" });
      const left = p.amountPaise - p.refunds.reduce((s, r) => s + r.amountPaise, 0);
      if (input.amountPaise > left) throw new BadRequestException({ code: "REFUND_TOO_LARGE", message: `At most ${left / 100} can still be refunded on this payment` });
      const refund = await tx.refund.create({ data: { paymentId: id, amountPaise: input.amountPaise, reason: input.reason, notes: input.notes, issuedBy: actor.id } });
      const sub = await tx.subscription.findUniqueOrThrow({ where: { id: p.subscriptionId } });
      if (sub.status !== "cancelled") {
        await tx.subscription.update({ where: { id: sub.id }, data: { status: "cancelled" } });
        await tx.subscriptionEvent.create({ data: { subscriptionId: sub.id, action: "cancelled_by_refund", reason: input.reason, staffId: actor.id, beforeJson: { status: sub.status }, afterJson: { status: "cancelled" } } });
      }
      await this.notes.notify({ personId: sub.personId, type: "membership", link: "/member/membership", title: `${sub.packageName} was cancelled`, body: `A refund of ₹${(input.amountPaise / 100).toLocaleString("en-IN")} was issued. The front desk can tell you more.` }, tx);
      return refund;
    });
    await this.audit.log({ actorId: actor.id, action: "payment.refund", entityType: "payment", entityId: id, after: { amountPaise: input.amountPaise, reason: input.reason }, ip });
    return out;
  }

  async resend(id: string, actor: Actor, ip?: string) {
    const p = await this.prisma.payment.findUnique({ where: { id }, include: { invoice: true, subscription: { include: { person: true } }, merchOrder: { include: { person: true } } } });
    if (!p?.invoice) throw new NotFoundException({ code: "NOT_FOUND", message: "Invoice not found" });
    const person = (p.subscription?.person ?? p.merchOrder?.person)!;
    if (!person.email) throw new BadRequestException({ code: "NO_EMAIL", message: "This member has no email address" });
    await this.prisma.emailOutbox.create({ data: { to: person.email, template: "invoice_issued", payloadJson: { invoiceNumber: p.invoice.invoiceNumber, paymentId: p.id, name: person.fullName } } });
    await this.audit.log({ actorId: actor.id, action: "invoice.resend", entityType: "payment", entityId: id, ip });
    return { ok: true };
  }

  /** B11: payments and invoices list (admins only). */
  async list(f: z.infer<typeof listSchema>) {
    const rows = await this.prisma.payment.findMany({
      where: {
        ...(f.status ? { status: f.status } : {}), ...(f.method ? { method: f.method } : {}),
        ...(f.from || f.to ? { receivedAt: { ...(f.from ? { gte: new Date(f.from + "T00:00:00+05:30") } : {}), ...(f.to ? { lt: new Date(new Date(f.to + "T00:00:00+05:30").getTime() + 86400_000) } : {}) } } : {}),
        ...(f.personId ? { OR: [{ subscription: { personId: f.personId } }, { merchOrder: { personId: f.personId } }] } : {}),
      },
      include: {
        invoice: true, refunds: true,
        subscription: { select: { packageName: true, person: { select: { id: true, fullName: true, member: { select: { memberCode: true } } } } } },
        merchOrder: { select: { number: true, person: { select: { id: true, fullName: true, member: { select: { memberCode: true } } } } } },
      },
      orderBy: { createdAt: "desc" }, take: 200,
    });
    // Merchandise sales look like memberships to the list, with the order number as the item name.
    return rows.map((r) => (r.subscription || !r.merchOrder ? r : { ...r, subscription: { packageName: `Merchandise M-${String(r.merchOrder.number).padStart(4, "0")}`, person: r.merchOrder.person } }));
  }

  async invoicePdf(paymentId: string, actor: Actor) {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { invoice: true, subscription: { include: { person: { include: { member: true } }, payments: true } }, merchOrder: { include: { lines: true, person: { include: { member: true } } } } },
    });
    if (!p?.invoice) throw new NotFoundException({ code: "NOT_FOUND", message: "Invoice not found" });
    if (actor.role === "TRAINER" && p.recordedBy !== actor.id) throw new ForbiddenException({ code: "FORBIDDEN", message: "Admins can open any invoice; trainers only ones they recorded" });
    const cfg = await this.settings.all();
    const s = p.subscription;
    if (!s && p.merchOrder) {
      const o = p.merchOrder;
      const data: InvoiceData = {
        studio: { name: cfg.studio_name as string, address: cfg.studio_address as string, phone: cfg.studio_phone as string, gstin: p.invoice.gstin, sac: p.invoice.sac },
        invoice: { number: p.invoice.invoiceNumber, issuedAt: p.invoice.issuedAt, gstRateBp: p.invoice.gstRateBp, taxablePaise: p.invoice.taxablePaise, cgstPaise: p.invoice.cgstPaise, sgstPaise: p.invoice.sgstPaise, totalPaise: p.invoice.totalPaise, gstin: p.invoice.gstin, sac: p.invoice.sac },
        voided: p.status === "voided" ? { reason: p.voidedReason } : null,
        member: { name: o.person.fullName, code: o.person.member?.memberCode ?? null, phone: o.person.phone },
        item: { name: o.lines.map((l) => `${l.name}${l.qty > 1 ? ` x ${l.qty}` : ""}`).join(", "), terms: `Order M-${String(o.number).padStart(4, "0")}`, originalPaise: o.totalPaise, discountLabel: null, finalPaise: o.totalPaise },
        payment: { method: p.method, reference: p.reference, receivedAt: p.receivedAt },
        paidToDatePaise: p.amountPaise, balancePaise: 0,
        codeLabel: "HSN",
      };
      return { buffer: await renderInvoice(data), filename: `${p.invoice.invoiceNumber}.pdf` };
    }
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Invoice not found" });
    const upTo = s.payments.filter((x) => x.createdAt <= p.createdAt).reduce((t, x) => t + x.amountPaise, 0);
    const disc = s.discountType === "percent" ? `${s.discountValue}%` : s.discountType === "fixed" ? `Rs ${(s.discountValue ?? 0) / 100}` : s.discountType === "price" ? "special price" : null;
    const data: InvoiceData = {
      studio: { name: cfg.studio_name as string, address: cfg.studio_address as string, phone: cfg.studio_phone as string, gstin: p.invoice.gstin, sac: p.invoice.sac },
      invoice: { number: p.invoice.invoiceNumber, issuedAt: p.invoice.issuedAt, gstRateBp: p.invoice.gstRateBp, taxablePaise: p.invoice.taxablePaise, cgstPaise: p.invoice.cgstPaise, sgstPaise: p.invoice.sgstPaise, totalPaise: p.invoice.totalPaise, gstin: p.invoice.gstin, sac: p.invoice.sac },
      voided: p.status === "voided" ? { reason: p.voidedReason } : null,
      member: { name: s.person.fullName, code: s.person.member?.memberCode ?? null, phone: s.person.phone },
      item: { name: s.packageName, terms: [s.durationDays && `${s.durationDays} days`, s.sessionsTotal && `${s.sessionsTotal} sessions`].filter(Boolean).join(" + "), originalPaise: s.priceOriginalPaise, discountLabel: disc, finalPaise: s.priceFinalPaise },
      payment: { method: p.method, reference: p.reference, receivedAt: p.receivedAt },
      paidToDatePaise: upTo, balancePaise: Math.max(0, s.priceFinalPaise - upTo),
    };
    return { buffer: await renderInvoice(data), filename: `${p.invoice.invoiceNumber}.pdf` };
  }
}
