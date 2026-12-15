import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { appearanceSchema, CharacterService, equipSchema, itemSchema } from "./character.service";
import { RewardsService } from "./rewards.service";
import { RULE_CODES, RULE_SCHEMAS, RuleCode } from "./rewards.rules";

/** Rewards, character and store as the member sees them. */
@Roles("MEMBER") @Controller("me")
export class MeRewardsController {
  constructor(private rewards: RewardsService, private chars: CharacterService) {}
  @Get("rewards") summary(@CurrentUser() u: AuthUser) { return this.rewards.summary(u.id); }
  @Get("achievements") achievements(@CurrentUser() u: AuthUser) { return this.rewards.achievements(u.id); }
  @Get("character") character(@CurrentUser() u: AuthUser) { return this.chars.character(u.id); }
  @Put("character/appearance") appearance(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.chars.setAppearance(u.id, parse(appearanceSchema, b)); }
  @Put("character/equip") equip(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.chars.equip(u.id, parse(equipSchema, b)); }
  @Get("store") store(@CurrentUser() u: AuthUser) { return this.chars.store(u.id); }
  @Post("store/:id/buy") @HttpCode(200) buy(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.chars.buy(u.id, id, req.ip); }
}

const ruleBody = z.object({ xp: z.number().int().min(0).max(1_000_000), coins: z.number().int().min(0).max(1_000_000), config: z.unknown().optional() });
const achBody = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().min(2).max(160), ruleType: z.enum(["visits", "streak_weeks", "level"]), threshold: z.number().int().min(1).max(100000), active: z.boolean().optional() });
const manualBody = z.object({ personId: z.string().uuid(), kind: z.enum(["xp", "coin"]), amount: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0, "Amount can't be zero"), reason: z.string().trim().min(3).max(200) });

/** Rewards settings (B16): admins only. */
@Roles("ADMIN") @Controller("rewards")
export class RewardsAdminController {
  constructor(private rewards: RewardsService, private prisma: PrismaService, private audit: AuditService, private notes: NotificationsService) {}

  @Get("rules") async rules() { return Object.values(await this.rewards.rules()); }

  @Put("rules/:code")
  async setRule(@CurrentUser() u: AuthUser, @Param("code") code: string, @Body() body: unknown, @Req() req: Request) {
    if (!(RULE_CODES as string[]).includes(code)) parse(z.never(), code);
    const b = parse(ruleBody, body);
    const schema = RULE_SCHEMAS[code as RuleCode].config;
    const config = schema ? parse(schema as z.ZodType, b.config) : null;
    const before = (await this.rewards.rules())[code as RuleCode];
    await this.prisma.rewardRule.upsert({ where: { code }, create: { code, xp: b.xp, coins: b.coins, configJson: (config ?? undefined) as never }, update: { xp: b.xp, coins: b.coins, configJson: (config ?? undefined) as never } });
    await this.audit.log({ actorId: u.id, action: "rewards.rule_change", entityType: "reward_rule", entityId: code, before, after: { ...b, config }, ip: req.ip });
    return (await this.rewards.rules())[code as RuleCode];
  }

  @Get("achievements") async achievements() { await this.rewards.ensureAchievements(); return this.prisma.achievement.findMany({ orderBy: { sortOrder: "asc" } }); }

  @Post("achievements")
  async addAchievement(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) {
    const b = parse(achBody, body);
    const max = await this.prisma.achievement.aggregate({ _max: { sortOrder: true } });
    const a = await this.prisma.achievement.create({ data: { ...b, active: b.active ?? true, code: `custom_${Date.now().toString(36)}`, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await this.audit.log({ actorId: u.id, action: "rewards.achievement_create", entityType: "achievement", entityId: a.id, after: b, ip: req.ip });
    return a;
  }

  @Patch("achievements/:id")
  async editAchievement(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) {
    const b = parse(achBody.partial(), body);
    const a = await this.prisma.achievement.update({ where: { id }, data: b });
    await this.audit.log({ actorId: u.id, action: "rewards.achievement_edit", entityType: "achievement", entityId: id, after: b, ip: req.ip });
    return a;
  }

  /** A member's balance, level and recent activity, for their profile page in the staff portal. */
  @Get("member/:personId") member(@Param("personId", ParseUUIDPipe) id: string) { return this.rewards.summary(id); }

  @Post("manual") @HttpCode(200)
  async manual(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) {
    const b = parse(manualBody, body);
    const p = await this.prisma.person.findUnique({ where: { id: b.personId }, select: { kind: true } });
    if (!p || p.kind !== "member") parse(z.never(), "member");
    const row = await this.prisma.rewardLedger.create({ data: { personId: b.personId, kind: b.kind, amount: b.amount, key: `manual:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, reasonCode: "manual", note: b.reason, createdBy: u.id } });
    await this.rewards.reconcile(b.personId, { announce: false });
    await this.audit.log({ actorId: u.id, action: "rewards.manual", entityType: "person", entityId: b.personId, after: { kind: b.kind, amount: b.amount, reason: b.reason, ledgerId: row.id }, ip: req.ip });
    await this.notes.notify({ personId: b.personId, type: "achievement", link: "/member/rewards", title: `${b.amount > 0 ? "+" : ""}${b.amount} ${b.kind === "xp" ? "XP" : "coins"}: ${b.reason}` });
    return this.rewards.summary(b.personId);
  }

  @Post("recalc/:personId") @HttpCode(200)
  async recalc(@Param("personId", ParseUUIDPipe) id: string) { await this.rewards.reconcile(id); return this.rewards.summary(id); }
}

/** Store admin (B17). */
@Roles("ADMIN") @Controller("catalog")
export class CatalogAdminController {
  constructor(private chars: CharacterService) {}
  @Get() list() { return this.chars.adminList(); }
  @Post() add(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.chars.adminCreate(parse(itemSchema, b), u.id, req.ip); }
  @Patch(":id") edit(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.chars.adminUpdate(id, parse(itemSchema.partial(), b), u.id, req.ip); }
}
