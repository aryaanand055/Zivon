import { z } from "zod";
import { GST_DEFAULT_BP } from "@zivon/shared";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");
const day = z.object({ open: hhmm, close: hhmm, breakFrom: hhmm.optional(), breakTo: hhmm.optional() }).nullable(); // null = closed all day; break = closed in the middle of the day
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const openingHours = z.object(Object.fromEntries(DAYS.map((d) => [d, day])) as Record<(typeof DAYS)[number], typeof day>);

/** Every studio setting: validator and default. Values are stored in studio_setting as JSON. */
export const SETTINGS = {
  studio_name: { schema: z.string().min(1).max(100), default: "Zivon Fitness Studio" },
  studio_phone: { schema: z.string().max(30), default: "+91 98944 99999" },
  studio_address: { schema: z.string().max(300), default: "" },
  // Real hours: 5:30 am to 12 noon and 4 pm to 9 pm daily. Closed from 12:00 to 16:00.
  opening_hours: {
    schema: openingHours,
    default: Object.fromEntries(DAYS.map((d) => [d, { open: "05:30", close: "21:00", breakFrom: "12:00", breakTo: "16:00" }])),
  },
  capacity: { schema: z.number().int().min(0).max(10000), default: 40 }, // informational only
  max_session_minutes: { schema: z.number().int().min(30).max(720), default: 150 }, // auto-close
  scan_cooldown_seconds: { schema: z.number().int().min(0).max(3600), default: 120 },
  // The device sends its own local clock time with no zone. Default IST (UTC+5:30).
  device_utc_offset_minutes: { schema: z.number().int().min(-720).max(840), default: 330 },
  gst_rate_default_bp: { schema: z.number().int().min(0).max(2800), default: GST_DEFAULT_BP },
  gstin: { schema: z.string().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "invalid GSTIN"), default: "" },
  sac_code: { schema: z.string().regex(/^\d{4,8}$/), default: "999723" },
  // HSN code printed on merchandise invoices (goods). Blank until the studio's accountant confirms it.
  merch_hsn: { schema: z.string().regex(/^$|^\d{4,8}$/), default: "" },
  display_show_names: { schema: z.boolean(), default: true },
  display_welcome_message: { schema: z.string().max(120), default: "" },
  // Scheduled report emails to admins (Phase 9): Monday for last week, the 1st for last month.
  report_weekly_email: { schema: z.boolean(), default: false },
  report_monthly_email: { schema: z.boolean(), default: false },
  report_scheduled_keys: { schema: z.array(z.string().max(40)).max(20), default: ["revenue", "gst-register", "memberships", "balances", "attendance"] },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];
