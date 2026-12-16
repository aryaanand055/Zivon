import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Appearance, buildLook, appearanceProblem, DEFAULT_APPEARANCE, Equipped, ItemData, ITEM_TYPES, payloadProblem } from "@zivon/shared";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { CATALOG_SEED } from "./catalog.seed";
import { RewardsService } from "./rewards.service";

export const appearanceSchema = z.object({ skin: z.number().int().optional(), build: z.string().optional(), hair: z.string().optional(), hairColor: z.number().int().optional(), face: z.string().optional(), mustache: z.string().optional(), beard: z.string().optional(), beardColor: z.number().int().optional() })
  .refine((a) => !appearanceProblem(a), { message: "Unknown look option" });
export const equipSchema = z.discriminatedUnion("slot", [
  z.object({ slot: z.enum(["outfit", "shoes", "effect", "title", "badge"]), itemId: z.string().uuid().nullable() }),
  z.object({ slot: z.literal("accessory"), itemIds: z.array(z.string().uuid()).max(3) }),
  z.object({ slot: z.literal("entrance"), itemId: z.string().uuid() }),
  z.object({ slot: z.literal("exit"), itemId: z.string().uuid() }),
]);
const gating = z.object({ type: z.enum(["visits", "streak_weeks", "level"]), value: z.number().int().min(1).max(100000) }).nullable();
export const itemSchema = z.object({
  type: z.enum(ITEM_TYPES), name: z.string().trim().min(2).max(60), description: z.string().trim().max(200).nullable().optional(),
  payload: z.record(z.string(), z.unknown()), coinPrice: z.number().int().min(0).max(1_000_000),
  minLevel: z.number().int().min(1).max(200).nullable().optional(), stockLimit: z.number().int().min(1).max(1_000_000).nullable().optional(),
  gating: gating.optional(), active: z.boolean().optional(), sortOrder: z.number().int().optional(),
});

type Item = { id: string; type: string; name: string; description: string | null; payloadJson: unknown; coinPrice: number; minLevel: number | null; stockLimit: number | null; stockSold: number; gatingJson: unknown; isDefault: boolean; active: boolean };
type Stats = { level: number; visitTotal: number; longestStreakWeeks: number; coinBalance: number };

export function lockReason(it: Item, s: Stats): string | null {
  if (it.minLevel && s.level < it.minLevel) return `Reach level ${it.minLevel}`;
  const g = it.gatingJson as { type: string; value: number } | null;
  if (g?.type === "visits" && s.visitTotal < g.value) return `Reach ${g.value} visits (you have ${s.visitTotal})`;
  if (g?.type === "streak_weeks" && s.longestStreakWeeks < g.value) return `Keep a ${g.value}-week streak (best so far ${s.longestStreakWeeks})`;
  if (g?.type === "level" && s.level < g.value) return `Reach level ${g.value}`;
  return null;
}

@Injectable()
export class CharacterService {
  constructor(private prisma: PrismaService, private rewards: RewardsService, private audit: AuditService) {}

  async seedCatalog() {
    if (await this.prisma.catalogItem.count()) return;
    await this.prisma.catalogItem.createMany({
      data: CATALOG_SEED.map((s, i) => ({ type: s.type, name: s.name, description: s.description ?? null, payloadJson: s.payload as never, coinPrice: s.price, minLevel: s.minLevel ?? null,
        stockLimit: s.stock ?? null, gatingJson: (s.gating ?? undefined) as never, isDefault: !!s.isDefault, sortOrder: i })),
    });
  }

  private async stats(personId: string): Promise<Stats> {
    return (await this.prisma.memberStats.findUnique({ where: { personId } })) ?? (await this.rewards.reconcile(personId, { announce: false })).stats;
  }
  private async ownedIds(personId: string) {
    const [defaults, inv] = await Promise.all([this.prisma.catalogItem.findMany({ where: { isDefault: true }, select: { id: true } }), this.prisma.inventoryItem.findMany({ where: { personId }, select: { itemId: true } })]);
    return new Set([...defaults.map((d) => d.id), ...inv.map((i) => i.itemId)]);
  }
  private shape(i: Item) { return { id: i.id, type: i.type, name: i.name, description: i.description, payload: i.payloadJson as Record<string, unknown>, coinPrice: i.coinPrice }; }

  /** A: character page data: base look, equipped items, owned items grouped for the wardrobe, and what is still locked. */
  async character(personId: string) {
    await this.seedCatalog();
    const [row, stats, owned, items] = await Promise.all([
      this.prisma.character.findUnique({ where: { personId } }), this.stats(personId), this.ownedIds(personId),
      this.prisma.catalogItem.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    ]);
    const appearance = { ...DEFAULT_APPEARANCE, ...((row?.appearanceJson as Partial<Appearance>) ?? {}) };
    const equipped = (row?.equippedJson ?? {}) as Equipped;
    const mine = items.filter((i) => owned.has(i.id)).map((i) => this.shape(i as Item));
    const locked = items.filter((i) => !owned.has(i.id)).map((i) => ({ ...this.shape(i as Item), lockedBy: lockReason(i as Item, stats), soldOut: i.stockLimit != null && i.stockSold >= i.stockLimit }));
    return { appearance, equipped, entrance: row?.entrance ?? "walk", exit: row?.exit ?? "walk", level: stats.level, owned: mine, locked,
      look: buildLook(appearance, equipped, mine.map((m) => ({ id: m.id, type: m.type, payload: m.payload }))) };
  }

  private async save(personId: string, patch: { appearanceJson?: object; equippedJson?: object; entrance?: string; exit?: string }) {
    await this.prisma.character.upsert({
      where: { personId }, update: patch as never,
      create: { personId, appearanceJson: (patch.appearanceJson ?? DEFAULT_APPEARANCE) as never, equippedJson: (patch.equippedJson ?? {}) as never, entrance: patch.entrance ?? "walk", exit: patch.exit ?? "walk" },
    });
  }

  async setAppearance(personId: string, a: z.infer<typeof appearanceSchema>) {
    const cur = await this.prisma.character.findUnique({ where: { personId } });
    await this.save(personId, { appearanceJson: { ...DEFAULT_APPEARANCE, ...((cur?.appearanceJson as object) ?? {}), ...a } });
    return this.character(personId);
  }

  async equip(personId: string, b: z.infer<typeof equipSchema>) {
    const owned = await this.ownedIds(personId);
    const cur = await this.prisma.character.findUnique({ where: { personId } });
    const equipped = { ...((cur?.equippedJson ?? {}) as Equipped) };
    const get = async (id: string, type: string) => {
      const it = await this.prisma.catalogItem.findUnique({ where: { id } });
      if (!it || it.type !== type || !it.active || !owned.has(id)) throw new BadRequestException({ code: "NOT_OWNED", message: "You don't have that item" });
      return it;
    };
    if (b.slot === "accessory") {
      for (const id of b.itemIds) await get(id, "accessory");
      equipped.accessories = [...new Set(b.itemIds)];
      await this.save(personId, { equippedJson: equipped });
    } else if (b.slot === "entrance" || b.slot === "exit") {
      const it = await get(b.itemId, "animation");
      const kind = (it.payloadJson as Record<string, string>)[b.slot];
      if (!kind) throw new BadRequestException({ code: "WRONG_KIND", message: `That item is not a${b.slot === "entrance" ? "n entrance" : " departure"}` });
      await this.save(personId, { [b.slot]: kind });
    } else {
      if (b.itemId) await get(b.itemId, b.slot);
      equipped[b.slot] = b.itemId;
      await this.save(personId, { equippedJson: equipped });
    }
    return this.character(personId);
  }

  // ---- digital store (A12) ----
  async store(personId: string) {
    await this.seedCatalog();
    const [stats, owned, items] = await Promise.all([this.stats(personId), this.ownedIds(personId), this.prisma.catalogItem.findMany({ where: { active: true, isDefault: false }, orderBy: [{ sortOrder: "asc" }] })]);
    return {
      coins: stats.coinBalance, level: stats.level,
      items: items.map((i) => {
        const soldOut = i.stockLimit != null && i.stockSold >= i.stockLimit;
        const isOwned = owned.has(i.id), lockedBy = isOwned ? null : lockReason(i as Item, stats);
        return { ...this.shape(i as Item), minLevel: i.minLevel, owned: isOwned, soldOut, stockLeft: i.stockLimit == null ? null : Math.max(0, i.stockLimit - i.stockSold),
          lockedBy, tooExpensive: !isOwned && !lockedBy && !soldOut && stats.coinBalance < i.coinPrice,
          canBuy: !isOwned && !lockedBy && !soldOut && stats.coinBalance >= i.coinPrice };
      }),
    };
  }

  async buy(personId: string, itemId: string, ip?: string) {
    await this.stats(personId);
    const out = await this.prisma.$transaction(async (tx) => {
      // Same lock as the rewards engine, so a purchase can't race a recalculation.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"rewards:" + personId}))`;
      const item = await tx.catalogItem.findUnique({ where: { id: itemId } });
      if (!item || !item.active || item.isDefault) throw new NotFoundException({ code: "NOT_FOUND", message: "That item isn't in the store" });
      if (await tx.inventoryItem.findUnique({ where: { personId_itemId: { personId, itemId } } })) throw new ConflictException({ code: "OWNED", message: "You already have this item" });
      const stats = await tx.memberStats.findUniqueOrThrow({ where: { personId } });
      const why = lockReason(item as Item, stats);
      if (why) throw new BadRequestException({ code: "LOCKED", message: why });
      const sums = await tx.rewardLedger.aggregate({ where: { personId, kind: "coin" }, _sum: { amount: true } });
      const balance = sums._sum.amount ?? 0;
      if (balance < item.coinPrice) throw new BadRequestException({ code: "NOT_ENOUGH_COINS", message: `You need ${item.coinPrice - balance} more coins` });
      if (item.stockLimit != null) {
        const r = await tx.catalogItem.updateMany({ where: { id: itemId, stockSold: { lt: item.stockLimit } }, data: { stockSold: { increment: 1 } } });
        if (r.count === 0) throw new ConflictException({ code: "SOLD_OUT", message: "Sold out" });
      } else await tx.catalogItem.update({ where: { id: itemId }, data: { stockSold: { increment: 1 } } });
      const purchase = await tx.storePurchase.create({ data: { personId, itemId, coins: item.coinPrice } });
      if (item.coinPrice > 0) await tx.rewardLedger.create({ data: { personId, kind: "coin", amount: -item.coinPrice, key: `purchase:${purchase.id}`, reasonCode: "purchase", note: item.name } });
      await tx.inventoryItem.create({ data: { personId, itemId, source: "purchase" } });
      await tx.memberStats.update({ where: { personId }, data: { coinBalance: balance - item.coinPrice } });
      return { item: item.name, coinsLeft: balance - item.coinPrice, purchaseId: purchase.id };
    });
    await this.audit.log({ actorId: personId, action: "store.buy", entityType: "catalog_item", entityId: itemId, after: out, ip });
    return out;
  }

  // ---- what the entrance screen needs ----
  /** Look, entrance, departure, effect and title for the screen. Null when the member never opened the character page. */
  async screenLook(personId: string) {
    const row = await this.prisma.character.findUnique({ where: { personId } });
    if (!row) return null;
    const eq = (row.equippedJson ?? {}) as Equipped;
    const ids = [eq.outfit, eq.shoes, eq.effect, eq.title, eq.badge, ...(eq.accessories ?? [])].filter((x): x is string => !!x);
    const items = ids.length ? await this.prisma.catalogItem.findMany({ where: { id: { in: ids } } }) : [];
    const data: ItemData[] = items.map((i) => ({ id: i.id, type: i.type, payload: i.payloadJson as Record<string, unknown> }));
    const pay = (id?: string | null) => data.find((d) => d.id === id)?.payload;
    const title = pay(eq.title)?.text as string | undefined, badge = pay(eq.badge)?.text as string | undefined;
    return {
      look: buildLook(row.appearanceJson as Partial<Appearance>, eq, data), entrance: row.entrance, exit: row.exit,
      effect: (pay(eq.effect)?.effect as string | undefined) ?? null, label: [badge, title].filter(Boolean).join(" ") || null,
    };
  }

  // ---- store admin (B17) ----
  async adminList() {
    await this.seedCatalog();
    const items = await this.prisma.catalogItem.findMany({ orderBy: { sortOrder: "asc" } });
    return items.map((i) => ({ ...this.shape(i as Item), minLevel: i.minLevel, stockLimit: i.stockLimit, sold: i.stockSold, gating: i.gatingJson, isDefault: i.isDefault, active: i.active, sortOrder: i.sortOrder }));
  }
  private check(b: Partial<z.infer<typeof itemSchema>>, type: string) {
    if (b.payload) { const p = payloadProblem(type, b.payload); if (p) throw new BadRequestException({ code: "VALIDATION", message: p }); }
  }
  async adminCreate(b: z.infer<typeof itemSchema>, actorId: string, ip?: string) {
    this.check(b, b.type);
    const max = await this.prisma.catalogItem.aggregate({ _max: { sortOrder: true } });
    const it = await this.prisma.catalogItem.create({ data: { type: b.type, name: b.name, description: b.description ?? null, payloadJson: b.payload as never, coinPrice: b.coinPrice, minLevel: b.minLevel ?? null, stockLimit: b.stockLimit ?? null, gatingJson: (b.gating ?? undefined) as never, active: b.active ?? true, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await this.audit.log({ actorId, action: "catalog.create", entityType: "catalog_item", entityId: it.id, after: b, ip });
    return it;
  }
  async adminUpdate(id: string, b: Partial<z.infer<typeof itemSchema>>, actorId: string, ip?: string) {
    const before = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Item not found" });
    if (b.type && b.type !== before.type && before.stockSold > 0) throw new BadRequestException({ code: "TYPE_LOCKED", message: "An item that was already sold can't change type" });
    this.check(b, b.type ?? before.type);
    if (b.stockLimit != null && b.stockLimit < before.stockSold) throw new BadRequestException({ code: "VALIDATION", message: `${before.stockSold} are already sold, so the limit can't be lower` });
    const it = await this.prisma.catalogItem.update({ where: { id }, data: { type: b.type, name: b.name, description: b.description, payloadJson: b.payload as never, coinPrice: b.coinPrice, minLevel: b.minLevel, stockLimit: b.stockLimit,
      gatingJson: b.gating === undefined ? undefined : ((b.gating ?? null) as never), active: b.active, sortOrder: b.sortOrder } });
    await this.audit.log({ actorId, action: "catalog.update", entityType: "catalog_item", entityId: id, before, after: it, ip });
    return it;
  }
}
