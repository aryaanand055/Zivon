// Pure money and date helpers (all money in integer paise).

/** Indian financial year label for a moment in time, e.g. 2026-12-14 -> "2026-27". Uses IST. */
export function financialYear(at: Date): string {
  const ist = new Date(at.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export const invoiceNumber = (fy: string, seq: number) => `ZIV-${fy}-${String(seq).padStart(5, "0")}`;
export const memberCode = (n: number) => `ZIV-M-${String(n).padStart(4, "0")}`;

/** Splits a GST-inclusive amount into taxable value and CGST/SGST (each half of the tax). */
export function gstSplit(totalPaise: number, rateBp: number) {
  const taxable = Math.round((totalPaise * 10000) / (10000 + rateBp));
  const tax = totalPaise - taxable;
  const cgst = Math.floor(tax / 2);
  return { taxablePaise: taxable, cgstPaise: cgst, sgstPaise: tax - cgst, totalPaise };
}

export type Discount = { type: "percent" | "fixed" | "price"; value: number };

/** Final price after a discount. percent: 0-100 (whole or hundredths not supported). fixed: paise off. price: set final price. */
export function applyDiscount(originalPaise: number, d?: Discount | null): number {
  if (!d) return originalPaise;
  if (d.type === "percent") return Math.round((originalPaise * (100 - d.value)) / 100);
  if (d.type === "fixed") return originalPaise - d.value;
  return d.value;
}

/** Calendar date (UTC midnight) for an IST "today". */
export function todayIst(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Whole years between a date of birth and today (IST). */
export function ageOn(dob: Date, today = todayIst()): number {
  let a = today.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday = today.getUTCMonth() < dob.getUTCMonth() || (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate());
  return beforeBirthday ? a - 1 : a;
}

/** A subscription activates once at least half of the final price is paid. */
export const activationThreshold = (finalPaise: number) => Math.ceil(finalPaise / 2);

type PaymentLike = { status: string; amountPaise: number; refunds?: { amountPaise: number }[] };
/** Money kept for a subscription: recorded payments minus refunds. Voided payments count for nothing. */
export const netPaid = (payments: PaymentLike[]) =>
  payments.filter((p) => p.status === "recorded").reduce((s, p) => s + p.amountPaise - (p.refunds ?? []).reduce((r, x) => r + x.amountPaise, 0), 0);
