// Shared rules and types used by api, web and display.
export type Role = "ADMIN" | "TRAINER" | "MEMBER";

/** Total XP needed to reach level L (PRD 5.3): 50 * L * (L - 1). */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);

/** Default password for a new member or staff account: "ZIVON" + last 4 digits of phone (forced change at first login). */
export const defaultPassword = (phone: string): string => "ZIVON" + phone.replace(/\D/g, "").slice(-4);

/** New passwords: at least 8 characters with a letter and a digit. Returns an error message or null. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Password must contain a letter and a number";
  return null;
}

export const GST_DEFAULT_BP = 1800;

export type PackageRuleType = "coexists" | "requires" | "excludes" | "replaces" | "after_expiry";
export const PACKAGE_RULE_TYPES: PackageRuleType[] = ["coexists", "requires", "excludes", "replaces", "after_expiry"];

export interface SessionUser {
  id: string;
  fullName: string;
  role: Role;
  mustChangePassword: boolean;
}

/** Digits only, dropping a leading 91 country code from 12-digit numbers. */
export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? d.slice(2) : d;
}

export * from "./look";

/** Level for a total XP (never below 1). */
export function levelFromXp(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

export * from "./fuzzy";
