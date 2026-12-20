import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import { PACKAGE_RULE_TYPES } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

const base = z.object({
  name: z.string().trim().min(1).max(100),
  code: z.string().trim().toUpperCase().max(12).nullable().default(null).transform((v) => v || null),
  category: z.string().trim().min(1).max(30).default("gym"),
  pricePaise: z.number().int().min(0).max(10_000_000, "A package price over ₹1,00,000 is probably an extra digit. Please check it."),
  durationDays: z.number().int().min(1).max(3650).nullable().default(null),
  sessionCount: z.number().int().min(1).max(10000).nullable().default(null),
  consumesSessionOnVisit: z.boolean().default(false),
  requiresTrainer: z.boolean().default(false),
  gstRateBp: z.number().int().min(0).max(2800).nullable().default(null),
  benefits: z.string().max(1000).nullable().default(null),
  isCustom: z.boolean().default(false),
  status: z.enum(["active", "archived"]).default("active"),
});
const rules = (v: z.infer<typeof base>, ctx: z.RefinementCtx) => {
  if (v.durationDays == null && v.sessionCount == null)
    ctx.addIssue({ code: "custom", message: "Set a duration, a session count, or both" });
  if (v.consumesSessionOnVisit && v.sessionCount == null)
    ctx.addIssue({ code: "custom", path: ["consumesSessionOnVisit"], message: "Needs a session count" });
};
export const packageSchema = base.superRefine(rules);
export type PackageInput = z.infer<typeof base>;
export const ruleSchema = z.object({ ruleType: z.enum(PACKAGE_RULE_TYPES as [string, ...string[]]), otherPackageId: z.string().uuid() });

@Injectable()
export class PackagesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(onlyActive: boolean, includeCustom = false) {
    const rows = await this.prisma.package.findMany({
      where: { ...(onlyActive ? { status: "active" as const } : {}), ...(onlyActive || !includeCustom ? { isCustom: false } : {}) },
      orderBy: [{ status: "asc" }, { pricePaise: "asc" }],
    });
    // How many people are on each package right now (a running membership).
    const counts = await this.prisma.subscription.groupBy({ by: ["packageId"], where: { status: "active" }, _count: { _all: true } });
    const by = new Map(counts.map((c) => [c.packageId, c._count._all]));
    return rows.map((p) => ({ ...p, enrolled: by.get(p.id) ?? 0 }));
  }

  async get(id: string) {
    const p = await this.prisma.package.findUnique({ where: { id }, include: { rules: { include: { otherPackage: { select: { id: true, name: true } } } } } });
    if (!p) throw new NotFoundException({ code: "NOT_FOUND", message: "Package not found" });
    return { ...p, rulesLocked: await this.inUse(id) };
  }

  /** Rules are locked once any subscription was sold from the package. */
  async inUse(id: string): Promise<boolean> { return (await this.prisma.subscription.count({ where: { packageId: id } })) > 0; }

  private async assertNameFree(name: string, exceptId?: string) {
    const dup = await this.prisma.package.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, status: "active", ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (dup) throw new ConflictException({ code: "DUPLICATE", message: "An active package with this name already exists" });
  }

  async create(input: PackageInput, actorId: string, ip?: string) {
    if (input.status === "active") await this.assertNameFree(input.name);
    const p = await this.prisma.package.create({ data: input });
    await this.audit.log({ actorId, action: "package.create", entityType: "package", entityId: p.id, after: p, ip });
    return p;
  }

  async update(id: string, patch: Record<string, unknown>, actorId: string, ip?: string) {
    const before = await this.prisma.package.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Package not found" });
    // Merge onto the current values and re-validate the whole package.
    const { id: _i, createdAt: _c, updatedAt: _u, ...current } = before;
    const r = packageSchema.safeParse({ ...current, ...patch });
    if (!r.success) throw new BadRequestException({ code: "VALIDATION", message: r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") });
    if (r.data.status === "active") await this.assertNameFree(r.data.name, id);
    // Existing subscriptions keep a snapshot of price and terms (Phase 2), so editing here is safe.
    const p = await this.prisma.package.update({ where: { id }, data: r.data });
    await this.audit.log({ actorId, action: "package.update", entityType: "package", entityId: id, before, after: p, ip });
    return p;
  }

  async addRule(id: string, ruleType: string, otherPackageId: string, actorId: string, ip?: string) {
    if (id === otherPackageId) throw new BadRequestException({ code: "VALIDATION", message: "A package can't have a rule with itself" });
    const [a, b] = await Promise.all([
      this.prisma.package.findUnique({ where: { id } }),
      this.prisma.package.findUnique({ where: { id: otherPackageId } }),
    ]);
    if (!a || !b) throw new NotFoundException({ code: "NOT_FOUND", message: "Package not found" });
    if (a.status !== "active" || b.status !== "active")
      throw new BadRequestException({ code: "VALIDATION", message: "Rules can only link active packages" });
    if (await this.inUse(id)) throw new ConflictException({ code: "RULES_LOCKED", message: "Rules are locked: subscriptions depend on this package" });
    try {
      const rule = await this.prisma.packageRule.create({ data: { packageId: id, ruleType: ruleType as never, otherPackageId } });
      await this.audit.log({ actorId, action: "package_rule.create", entityType: "package", entityId: id, after: rule, ip });
      return rule;
    } catch (e: any) {
      if (e?.code === "P2002") throw new ConflictException({ code: "DUPLICATE", message: "That rule already exists" });
      throw e;
    }
  }

  async removeRule(id: string, ruleId: string, actorId: string, ip?: string) {
    const rule = await this.prisma.packageRule.findFirst({ where: { id: ruleId, packageId: id } });
    if (!rule) throw new NotFoundException({ code: "NOT_FOUND", message: "Rule not found" });
    if (await this.inUse(id)) throw new ConflictException({ code: "RULES_LOCKED", message: "Rules are locked: subscriptions depend on this package" });
    await this.prisma.packageRule.delete({ where: { id: ruleId } });
    await this.audit.log({ actorId, action: "package_rule.delete", entityType: "package", entityId: id, before: rule, ip });
  }
}
