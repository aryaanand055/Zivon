import { z } from "zod";

const step = z.object({ at: z.number().int().min(1).max(100000), xp: z.number().int().min(0).max(1_000_000), coins: z.number().int().min(0).max(1_000_000) });
export const RULE_SCHEMAS = {
  visit: { config: null },
  weekly_streak: { config: z.object({ targetDays: z.number().int().min(1).max(7), freezes: z.number().int().min(0).max(4) }) },
  visit_milestone: { config: z.object({ steps: z.array(step).max(20) }) },
  streak_milestone: { config: z.object({ steps: z.array(step).max(20) }) },
} as const;
export type RuleCode = keyof typeof RULE_SCHEMAS;
export const RULE_CODES = Object.keys(RULE_SCHEMAS) as RuleCode[];

export interface Step { at: number; xp: number; coins: number }
export interface Rule { code: RuleCode; label: string; xp: number; coins: number; config: any }

/** Default rates from PRD 5.3. Admins change them in Rewards settings; a change applies to what is earned from then on. */
export const DEFAULT_RULES: Record<RuleCode, Rule> = {
  visit: { code: "visit", label: "Each rewarded visit (first check-in of the day)", xp: 10, coins: 10, config: null },
  weekly_streak: { code: "weekly_streak", label: "Weekly streak met", xp: 50, coins: 50, config: { targetDays: 5, freezes: 2 } },
  visit_milestone: { code: "visit_milestone", label: "Visit milestones (total rewarded visits)", xp: 0, coins: 0, config: { steps: [
    { at: 10, xp: 100, coins: 100 }, { at: 50, xp: 250, coins: 250 }, { at: 100, xp: 500, coins: 500 }, { at: 250, xp: 1000, coins: 1000 }, { at: 500, xp: 2000, coins: 2000 } ] } },
  streak_milestone: { code: "streak_milestone", label: "Streak milestones (weeks in a row)", xp: 0, coins: 0, config: { steps: [
    { at: 4, xp: 200, coins: 200 }, { at: 12, xp: 500, coins: 500 }, { at: 26, xp: 1000, coins: 1000 }, { at: 52, xp: 2500, coins: 2500 } ] } },
};

export const DEFAULT_ACHIEVEMENTS = [
  { code: "first_visit", name: "First visit", description: "Check in for the first time", ruleType: "visits", threshold: 1 },
  { code: "visits_10", name: "Getting started", description: "10 visits", ruleType: "visits", threshold: 10 },
  { code: "visits_50", name: "Regular", description: "50 visits", ruleType: "visits", threshold: 50 },
  { code: "visits_100", name: "Centurion", description: "100 visits", ruleType: "visits", threshold: 100 },
  { code: "visits_250", name: "Iron habit", description: "250 visits", ruleType: "visits", threshold: 250 },
  { code: "visits_500", name: "Studio legend", description: "500 visits", ruleType: "visits", threshold: 500 },
  { code: "streak_4", name: "One month strong", description: "4 weeks in a row", ruleType: "streak_weeks", threshold: 4 },
  { code: "streak_12", name: "Three months strong", description: "12 weeks in a row", ruleType: "streak_weeks", threshold: 12 },
  { code: "streak_26", name: "Half a year strong", description: "26 weeks in a row", ruleType: "streak_weeks", threshold: 26 },
  { code: "streak_52", name: "A full year", description: "52 weeks in a row", ruleType: "streak_weeks", threshold: 52 },
  { code: "level_5", name: "Level 5", description: "Reach level 5", ruleType: "level", threshold: 5 },
  { code: "level_10", name: "Level 10", description: "Reach level 10", ruleType: "level", threshold: 10 },
].map((a, i) => ({ ...a, sortOrder: i }));
