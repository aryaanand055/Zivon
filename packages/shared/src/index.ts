// Shared rules and types (XP/level formula, roles) used by api, web and display.
export type Role = "ADMIN" | "TRAINER" | "MEMBER";

/** Total XP needed to reach level L (PRD 5.3): 50 * L * (L - 1). */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);
