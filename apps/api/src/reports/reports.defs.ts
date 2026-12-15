export type ColType = "text" | "int" | "money" | "date" | "pct";
export interface Column { key: string; label: string; type: ColType }
export interface Report {
  key: string; title: string; subtitle: string;
  columns: Column[]; rows: Record<string, string | number | null>[];
  /** Headline numbers shown above the table and in the scheduled email. */
  totals: { label: string; value: number | string; type: ColType }[];
}
export interface ReportInfo { key: string; title: string; description: string; usesPeriod: boolean }

export const REPORT_LIST: ReportInfo[] = [
  { key: "revenue", title: "Revenue", description: "Collected, refunded and net money for each day.", usesPeriod: true },
  { key: "payments-by-method", title: "Payments by method", description: "Cash, UPI, card and bank totals.", usesPeriod: true },
  { key: "gst-register", title: "GST invoice register", description: "Every invoice with taxable value, CGST and SGST. Voided invoices are marked.", usesPeriod: true },
  { key: "memberships", title: "Memberships", description: "Active, expiring in 30 days, and expired in the last 30 days (as of today).", usesPeriod: false },
  { key: "balances", title: "Part-paid balances", description: "Memberships with money still due (as of today).", usesPeriod: false },
  { key: "attendance", title: "Attendance", description: "Members visiting each day. Staff are not counted.", usesPeriod: true },
  { key: "peak-hours", title: "Peak hours", description: "Check-ins by hour of the day, and the average per day.", usesPeriod: true },
  { key: "retention", title: "Retention", description: "Memberships that ended in the period and whether the member renewed within 30 days.", usesPeriod: true },
  { key: "trainers", title: "Trainer clients and sessions", description: "Clients and PT sessions used per trainer.", usesPeriod: true },
  { key: "merchandise", title: "Merchandise", description: "Cash sales and coin redemptions by item, and how many variants are low on stock.", usesPeriod: true },
  { key: "rewards", title: "Rewards issued", description: "XP and coins awarded, reversed and spent.", usesPeriod: true },
];
export const REPORT_KEYS = REPORT_LIST.map((r) => r.key);
export const DEFAULT_SCHEDULED = ["revenue", "gst-register", "memberships", "balances", "attendance"];
