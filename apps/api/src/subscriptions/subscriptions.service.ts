import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { Role } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { activationThreshold, addDays, applyDiscount, isoDate, netPaid, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "../generated/prisma/client";
import { SettingsService } from "../settings/settings.service";
import { packageSchema } from "../packages/packages.service";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !isNaN(Date.parse(d)), "Invalid date");

export const createSchema = z.object({
  personId: z.string().uuid(),
  packageId: z.string().uuid().optional(),
  // Staff-defined one-off package (custom duration and/or sessions).
  custom: packageSchema.optional(),
  trainerId: z.string().uuid().optional(),
  startDate: date.optional(),
  discount: z.object({ type: z.enum(["percent", "fixed", "price"]), value: z.number().int().min(0) }).optional(),
  complimentary: z.boolean().optional(),
  remarks: z.string().trim().max(300).optional(),
}).refine((v) => !!v.packageId !== !!v.custom, { message: "Choose a package or define a custom one" });
export type CreateInput = z.infer<typeof createSchema>;

export const adjustSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("pause"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("resume"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("extend"), days: z.number().int().min(1).max(3650), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("set_end"), date, reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("add_sessions"), count: z.number().int().min(1).max(10000), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("deduct_sessions"), count: z.number().int().min(1).max(10000), reason: z.string().trim().min(3).max(300) }),
]);

const LIVE = ["pending", "scheduled", "active", "paused"] as const;
export type Actor = { id: string; role: Role };

@Injectable()
export class SubscriptionsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private settings: SettingsService) {}

  /** Moves scheduled -> active on the start date and active -> expired after the end date. A daily job takes over in a later phase. */
  async syncStatuses(personId?: string) {
    const today = todayIst();
    const scope = personId ? { personId } : {};
    await this.prisma.subscription.updateMany({ where: { ...scope, status: "scheduled", startDate: { lte: today } }, data: { status: "active" } });
    await this.prisma.subscription.updateMany({ where: { ...scope, status: "active", endDate: { lt: today } }, data: { status: "expired" } });
  }

  /** Rules between the chosen package and what the person already holds. Errors block the sale; warnings are shown. */
  async checkCompatibility(personId: string, pkgId: string, start: Date) {
    await this.syncStatuses(personId);
    const pkg = await this.prisma.package.findUniqueOrThrow({ where: { id: pkgId }, include: { rules: { include: { otherPackage: true } } } });
    const live = await this.prisma.subscription.findMany({ where: { personId, status: { in: [...LIVE] } } });
    const errors: string[] = [], warnings: string[] = [];
    for (const s of live) {
      if (s.packageId === pkgId && s.endDate && s.endDate >= start)
        errors.push(`Already has ${pkg.name} until ${isoDate(s.endDate)}. Start the new one on or after ${isoDate(addDays(s.endDate, 1))}.`);
    }
    for (const r of pkg.rules) {
      const other = r.otherPackage.name;
      const held = live.filter((s) => s.packageId === r.otherPackageId);
      if (r.ruleType === "excludes" && held.length) errors.push(`${pkg.name} can't be combined with ${other}, which this member has.`);
      if (r.ruleType === "requires" && !held.some((s) => s.status !== "pending")) errors.push(`${pkg.name} requires an active ${other}.`);
      if (r.ruleType === "after_expiry") {
        const ends = held.map((s) => s.endDate).filter((d): d is Date => !!d && d >= start);
        if (ends.length) errors.push(`${pkg.name} can only start after ${other} ends on ${isoDate(new Date(Math.max(...ends.map((d) => d.getTime()))))}.`);
      }
      if (r.ruleType === "replaces" && held.length) warnings.push(`${pkg.name} is meant to replace ${other}. Cancel the old one manually if that's intended.`);
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  async create(input: CreateInput, actor: Actor, ip?: string) {
    if (input.complimentary && actor.role !== "ADMIN") throw new ForbiddenException({ code: "FORBIDDEN", message: "Only admins can give a complimentary membership" });
    const person = await this.prisma.person.findUnique({ where: { id: input.personId } });
    if (!person || person.kind !== "member") throw new NotFoundException({ code: "NOT_FOUND", message: "Member not found" });
    if (person.status === "archived") throw new BadRequestException({ code: "ARCHIVED", message: "Restore the archived account before selling a membership" });

    const today = todayIst();
    const start = input.startDate ? new Date(input.startDate + "T00:00:00Z") : today;
    if (start < today && actor.role !== "ADMIN") throw new BadRequestException({ code: "VALIDATION", message: "Start date can't be in the past" });

    let pkg = input.packageId ? await this.prisma.package.findUnique({ where: { id: input.packageId } }) : null;
    if (input.packageId && (!pkg || pkg.status !== "active")) throw new BadRequestException({ code: "VALIDATION", message: "Choose an active package" });
    if (!pkg) pkg = await this.prisma.package.create({ data: { ...input.custom!, isCustom: true } });
    if (pkg.requiresTrainer) {
      if (!input.trainerId) throw new BadRequestException({ code: "VALIDATION", message: "This package needs a trainer" });
    }
    if (input.trainerId && !(await this.prisma.staff.findFirst({ where: { personId: input.trainerId, role: "trainer", active: true, person: { status: "active" } } })))
      throw new BadRequestException({ code: "VALIDATION", message: "Choose an active trainer" });

    if (input.packageId) {
      const check = await this.checkCompatibility(person.id, pkg.id, start);
      if (!check.ok) throw new ConflictException({ code: "INCOMPATIBLE", message: check.errors.join(" "), errors: check.errors, warnings: check.warnings });
    }

    const original = pkg.pricePaise;
    let final = input.complimentary ? 0 : applyDiscount(original, input.discount);
    if (final < 0 || final > original) throw new BadRequestException({ code: "VALIDATION", message: "Discounted price must be between 0 and the package price" });
    if (input.discount?.type === "percent" && input.discount.value > 100) throw new BadRequestException({ code: "VALIDATION", message: "Percent discount can't exceed 100" });
    const gstRateBp = pkg.gstRateBp ?? ((await this.settings.get("gst_rate_default_bp")) as number);
    const free = input.complimentary || final === 0;

    const sub = await this.prisma.$transaction(async (tx) => {
      const s = await tx.subscription.create({
        data: {
          personId: person.id, packageId: pkg!.id, trainerId: input.trainerId ?? null,
          // A membership starts on its start date whatever has been paid; the unpaid part is tracked as a balance.
          status: start <= today ? "active" : "scheduled",
          startDate: start, endDate: pkg!.durationDays ? addDays(start, pkg!.durationDays - 1) : null,
          sessionsTotal: pkg!.sessionCount, packageName: pkg!.name, durationDays: pkg!.durationDays,
          consumesSessionOnVisit: pkg!.consumesSessionOnVisit, gstRateBp,
          priceOriginalPaise: original, discountType: input.discount?.type, discountValue: input.discount?.value,
          priceFinalPaise: final, isComplimentary: !!input.complimentary, createdBy: actor.id,
        },
      });
      await tx.subscriptionEvent.create({ data: { subscriptionId: s.id, action: "created", staffId: actor.id, reason: input.remarks || null, afterJson: { status: s.status, priceFinalPaise: final } } });
      return s;
    });
    await this.audit.log({ actorId: actor.id, action: "subscription.create", entityType: "subscription", entityId: sub.id, after: { personId: person.id, package: pkg.name, priceFinalPaise: final, discount: input.discount ?? null, complimentary: !!input.complimentary }, ip });
    if (person.email)
      await this.prisma.emailOutbox.create({ data: { to: person.email, template: "subscription_created", payloadJson: {
        name: person.fullName, packageName: pkg.name, startDate: start.toISOString().slice(0, 10), endDate: sub.endDate ? sub.endDate.toISOString().slice(0, 10) : null, pricePaise: final, duePaise: free ? 0 : final } } }).catch(() => undefined);
    return sub;
  }

  /** Sessions used = live (not voided) deductions. */
  async sessionsUsed(tx: Prisma.TransactionClient | PrismaService, subscriptionId: string) {
    return tx.sessionUse.count({ where: { subscriptionId, voidedAt: null } });
  }

  /** Keeps `exhausted` in step with the sessions left: used up -> exhausted, session given back -> active again. */
  async refreshSessionState(tx: Prisma.TransactionClient, subscriptionId: string, actorId?: string | null) {
    const s = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
    if (s.sessionsTotal == null) return s.status;
    const used = await this.sessionsUsed(tx, subscriptionId);
    let status: typeof s.status | null = null;
    if (used >= s.sessionsTotal && s.status === "active") status = "exhausted";
    else if (used < s.sessionsTotal && s.status === "exhausted") status = s.endDate && s.endDate < todayIst() ? "expired" : "active";
    if (!status) return s.status;
    await tx.subscription.update({ where: { id: s.id }, data: { status } });
    await tx.subscriptionEvent.create({ data: { subscriptionId: s.id, action: status === "exhausted" ? "sessions_used_up" : "sessions_available_again", staffId: actorId ?? null, beforeJson: { status: s.status }, afterJson: { status } } });
    return status;
  }

  /** Activates a pending subscription once at least half of its price is paid. Call inside the payment transaction. */
  async activateIfPaid(tx: Prisma.TransactionClient, subscriptionId: string, actorId: string) {
    const s = await tx.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { payments: { include: { refunds: true } } } });
    if (s.status !== "pending" || netPaid(s.payments) < activationThreshold(s.priceFinalPaise)) return s.status;
    const status = s.startDate <= todayIst() ? "active" : "scheduled";
    await tx.subscription.update({ where: { id: s.id }, data: { status } });
    await tx.subscriptionEvent.create({ data: { subscriptionId: s.id, action: "activated", staffId: actorId, beforeJson: { status: "pending" }, afterJson: { status } } });
    return status;
  }

  private async load(id: string, actor: Actor) {
    await this.syncStatuses();
    const s = await this.prisma.subscription.findUnique({
      where: { id },
      include: { person: { select: { id: true, fullName: true, phone: true, member: { select: { memberCode: true } } } }, trainer: { select: { id: true, fullName: true } },
        payments: { include: { refunds: true, invoice: true }, orderBy: { createdAt: "asc" } }, events: { orderBy: { at: "asc" } },
        sessionUses: { where: { voidedAt: null }, orderBy: { usedOn: "asc" } } },
    });
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
    if (actor.role === "TRAINER" && s.trainerId !== actor.id && s.createdBy !== actor.id) throw new ForbiddenException({ code: "FORBIDDEN", message: "Not your client" });
    return s;
  }

  private shape(s: Awaited<ReturnType<SubscriptionsService["load"]>>, actor: Actor) {
    const paid = netPaid(s.payments);
    const { payments, events, sessionUses, ...rest } = s;
    const base = { ...rest, sessionUses, sessionsUsed: sessionUses.length, paidPaise: paid, balanceDuePaise: s.status === "cancelled" ? 0 : Math.max(0, s.priceFinalPaise - s.writtenOffPaise - paid) };
    // Trainers see the balance and can record payments, but not the payment history.
    return actor.role === "ADMIN" ? { ...base, payments, events } : { ...base, events };
  }

  async get(id: string, actor: Actor) { return this.shape(await this.load(id, actor), actor); }

  async listForPerson(personId: string, actor: Actor) {
    await this.syncStatuses(personId);
    const rows = await this.prisma.subscription.findMany({
      where: { personId, ...(actor.role === "TRAINER" ? { OR: [{ trainerId: actor.id }, { createdBy: actor.id }] } : {}) },
      include: { trainer: { select: { id: true, fullName: true } }, payments: { include: { refunds: true } }, _count: { select: { sessionUses: { where: { voidedAt: null } } } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((s) => {
      const paid = netPaid(s.payments);
      const { payments, _count, ...rest } = s;
      return { ...rest, sessionsUsed: _count.sessionUses, paidPaise: paid, balanceDuePaise: s.status === "cancelled" ? 0 : Math.max(0, s.priceFinalPaise - s.writtenOffPaise - paid) };
    });
  }

  /** Admin changes (each needs a reason and is logged as a subscription event). */
  /** The studio accepts that the remaining balance will not be collected. Keeps the amount so it can be undone. */
  async writeOff(id: string, reason: string, actor: Actor, ip?: string) {
    const s = await this.prisma.subscription.findUnique({ where: { id }, include: { payments: { include: { refunds: true } } } });
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
    const due = s.priceFinalPaise - s.writtenOffPaise - netPaid(s.payments);
    if (due <= 0) throw new BadRequestException({ code: "NOTHING_DUE", message: "There is no balance to write off" });
    await this.prisma.subscription.update({ where: { id }, data: { writtenOffPaise: s.writtenOffPaise + due, writtenOffAt: new Date(), writtenOffReason: reason.trim() } });
    await this.audit.log({ actorId: actor.id, action: "subscription.write_off", entityType: "subscription", entityId: id, before: { writtenOffPaise: s.writtenOffPaise }, after: { writtenOffPaise: s.writtenOffPaise + due, reason }, ip });
    return { ok: true, writtenOffPaise: s.writtenOffPaise + due };
  }

  async undoWriteOff(id: string, actor: Actor, ip?: string) {
    const s = await this.prisma.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
    await this.prisma.subscription.update({ where: { id }, data: { writtenOffPaise: 0, writtenOffAt: null, writtenOffReason: null } });
    await this.audit.log({ actorId: actor.id, action: "subscription.write_off_undo", entityType: "subscription", entityId: id, before: { writtenOffPaise: s.writtenOffPaise }, after: { writtenOffPaise: 0 }, ip });
    return { ok: true };
  }

  async adjust(id: string, a: z.infer<typeof adjustSchema>, actor: Actor, ip?: string) {
    const s = await this.prisma.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundException({ code: "NOT_FOUND", message: "Membership not found" });
    const bad = (m: string) => new BadRequestException({ code: "VALIDATION", message: m });
    const today = todayIst();
    let data: Prisma.SubscriptionUpdateInput = {};
    switch (a.action) {
      case "cancel":
        if (!(LIVE as readonly string[]).includes(s.status)) throw bad("Only a live membership can be cancelled");
        data = { status: "cancelled" }; break;
      case "pause":
        if (s.status !== "active") throw bad("Only an active membership can be paused");
        data = { status: "paused", pausedAt: today }; break;
      case "resume": {
        if (s.status !== "paused" || !s.pausedAt) throw bad("This membership isn't paused");
        const days = Math.max(0, Math.round((today.getTime() - s.pausedAt.getTime()) / 86400_000));
        data = { status: "active", pausedAt: null, ...(s.endDate ? { endDate: addDays(s.endDate, days) } : {}) }; break;
      }
      case "extend":
        if (!s.endDate) throw bad("This membership has no end date");
        data = { endDate: addDays(s.endDate, a.days) }; break;
      case "set_end": {
        const d = new Date(a.date + "T00:00:00Z");
        if (d < s.startDate) throw bad("End date can't be before the start date");
        data = { endDate: d, ...(s.status === "expired" && d >= today ? { status: "active" } : {}) }; break;
      }
      case "add_sessions":
        if (s.sessionsTotal == null) throw bad("This membership isn't session-based");
        data = { sessionsTotal: s.sessionsTotal + a.count }; break;
      case "deduct_sessions":
        if (s.sessionsTotal == null) throw bad("This membership isn't session-based");
        if (a.count > s.sessionsTotal - (await this.sessionsUsed(this.prisma, id))) throw bad("Can't remove more sessions than are still unused");
        data = { sessionsTotal: s.sessionsTotal - a.count }; break;
    }
    const after = await this.prisma.$transaction(async (tx) => {
      let u = await tx.subscription.update({ where: { id }, data });
      if (a.action === "add_sessions" || a.action === "deduct_sessions") { await this.refreshSessionState(tx, id, actor.id); u = await tx.subscription.findUniqueOrThrow({ where: { id } }); }
      await tx.subscriptionEvent.create({
        data: { subscriptionId: id, action: a.action, reason: a.reason, staffId: actor.id,
          beforeJson: { status: s.status, endDate: s.endDate, sessionsTotal: s.sessionsTotal }, afterJson: { status: u.status, endDate: u.endDate, sessionsTotal: u.sessionsTotal } },
      });
      return u;
    });
    await this.audit.log({ actorId: actor.id, action: `subscription.${a.action}`, entityType: "subscription", entityId: id, before: { status: s.status, endDate: s.endDate, sessionsTotal: s.sessionsTotal }, after: { status: after.status, endDate: after.endDate, sessionsTotal: after.sessionsTotal, reason: a.reason }, ip });
    return after;
  }
}
