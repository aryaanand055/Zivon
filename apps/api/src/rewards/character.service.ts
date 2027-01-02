import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Appearance, buildLook, appearanceProblem, DEFAULT_APPEARANCE, Equipped, ItemData, ITEM_TYPES, payloadProblem } from "@zivon/shared";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { CATALOG_SEED, levelForPrice } from "./catalog.seed";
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
  payload: z.record(z.string(), z.unknown()),
  minLevel: z.number().int().min(1).max(200).nullable().optional(),
  gating: gating.optional(), active: z.boolean().optional(), sortOrder: z.number().int().optional(),
});

type Item = { id: string; type: string; name: string; description: string | null; payloadJson: unknown; minLevel: number | null; gatingJson: unknown; isDefault: boolean; active: boolean };
type Stats = { level: number; visitTotal: number; longestStreakWeeks: number };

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
      data: CATALOG_SEED.map((s, i) => ({ type: s.type, name: s.name, description: s.description ?? null, payloadJson: s.payload as never, minLevel: Math.max(s.minLevel ?? 0, levelForPrice(s.price) ?? 0) || null,
        gatingJson: (s.gating ?? undefined) as never, isDefault: !!s.isDefault, sortOrder: i })),
    });
  }

  private async stats(personId: string): Promise<Stats> {
    return (await this.prisma.memberStats.findUnique({ where: { personId } })) ?? (await this.rewards.reconcile(personId, { announce: false })).stats;
  }
  /** Everything a member can wear: free items, anything unlocked by their level, visits or streak, and anything they already owned before unlocks replaced the store. */
  private async ownedIds(personId: string, stats: Stats, items?: Item[]) {
    const [all, inv] = await Promise.all([items ? Promise.resolve(items) : this.prisma.catalogItem.findMany({ where: { active: true } }) as Promise<Item[]>, this.prisma.inventoryItem.findMany({ where: { personId }, select: { itemId: true } })]);
    return new Set([...all.filter((i) => i.isDefault || !lockReason(i, stats)).map((i) => i.id), ...inv.map((i) => i.itemId)]);
  }
  private shape(i: Item) { return { id: i.id, type: i.type, name: i.name, description: i.description, payload: i.payloadJson as Record<string, unknown> }; }

  /** A: character page data: base look, equipped items, owned items grouped for the wardrobe, and what is still locked. */
  async character(personId: string) {
    await this.seedCatalog();
    const [row, stats, items] = await Promise.all([
      this.prisma.character.findUnique({ where: { personId } }), this.stats(personId),
      this.prisma.catalogItem.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    ]);
    const owned = await this.ownedIds(personId, stats, items as Item[]);
    const appearance = { ...DEFAULT_APPEARANCE, ...((row?.appearanceJson as Partial<Appearance>) ?? {}) };
    const equipped = (row?.equippedJson ?? {}) as Equipped;
    const mine = items.filter((i) => owned.has(i.id)).map((i) => this.shape(i as Item));
    const locked = items.filter((i) => !owned.has(i.id)).map((i) => ({ ...this.shape(i as Item), minLevel: i.minLevel, lockedBy: lockReason(i as Item, stats) }));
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
    const owned = await this.ownedIds(personId, await this.stats(personId));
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
    return items.map((i) => ({ ...this.shape(i as Item), minLevel: i.minLevel, gating: i.gatingJson, isDefault: i.isDefault, active: i.active, sortOrder: i.sortOrder }));
  }
  private check(b: Partial<z.infer<typeof itemSchema>>, type: string) {
    if (b.payload) { const p = payloadProblem(type, b.payload); if (p) throw new BadRequestException({ code: "VALIDATION", message: p }); }
  }
  async adminCreate(b: z.infer<typeof itemSchema>, actorId: string, ip?: string) {
    this.check(b, b.type);
    const max = await this.prisma.catalogItem.aggregate({ _max: { sortOrder: true } });
    const it = await this.prisma.catalogItem.create({ data: { type: b.type, name: b.name, description: b.description ?? null, payloadJson: b.payload as never, minLevel: b.minLevel ?? null, gatingJson: (b.gating ?? undefined) as never, active: b.active ?? true, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await this.audit.log({ actorId, action: "catalog.create", entityType: "catalog_item", entityId: it.id, after: b, ip });
    return it;
  }
  async adminUpdate(id: string, b: Partial<z.infer<typeof itemSchema>>, actorId: string, ip?: string) {
    const before = await this.prisma.catalogItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Item not found" });
    this.check(b, b.type ?? before.type);
    const it = await this.prisma.catalogItem.update({ where: { id }, data: { type: b.type, name: b.name, description: b.description, payloadJson: b.payload as never, minLevel: b.minLevel,
      gatingJson: b.gating === undefined ? undefined : ((b.gating ?? null) as never), active: b.active, sortOrder: b.sortOrder } });
    await this.audit.log({ actorId, action: "catalog.update", entityType: "catalog_item", entityId: id, before, after: it, ip });
    return it;
  }
}
