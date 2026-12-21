/**
 * Email templates. Pure functions: payload from email_outbox in, subject + html + text out.
 * Every template that the app queues into email_outbox must be listed in TEMPLATES.
 */
export interface Studio { name: string; phone: string; address: string; webUrl: string }
export interface Rendered { subject: string; html: string; text: string }
type P = Record<string, any>;

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 });

interface Body { subject: string; preheader: string; heading: string; paragraphs: string[]; code?: string; rows?: [string, string][]; cta?: { label: string; path: string }; text?: string[] }

/** Warm-white card, black header with gold wordmark: matches the studio look. Inline CSS only (email clients). */
function layout(s: Studio, b: Body): Rendered {
  const url = (p: string) => s.webUrl.replace(/\/$/, "") + p;
  const rows = b.rows?.length
    ? `<table role="presentation" width="100%" style="margin:18px 0;border-collapse:collapse">${b.rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #ece6d8;color:#7a7466;font-size:14px">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #ece6d8;text-align:right;font-size:14px;color:#1a1a1a;font-weight:600">${esc(v)}</td></tr>`).join("")}</table>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f5f1e8;font-family:Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${esc(b.preheader)}</span>
<table role="presentation" width="100%" style="background:#f5f1e8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="560" style="max-width:560px;width:100%;background:#fffdf8;border-radius:14px;overflow:hidden;border:1px solid #e6dfcc">
<tr><td style="background:#0d0d0d;padding:22px 28px;color:#d4af37;font-size:20px;letter-spacing:3px;font-weight:700">${esc(s.name.toUpperCase())}</td></tr>
<tr><td style="padding:30px 28px 8px">
<h1 style="margin:0 0 14px;font-size:22px;color:#1a1a1a">${esc(b.heading)}</h1>
${b.paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#33302a">${esc(p)}</p>`).join("")}
${b.code ? `<div style="margin:18px 0;padding:16px;text-align:center;background:#0d0d0d;color:#d4af37;font-size:32px;letter-spacing:10px;font-weight:700;border-radius:10px">${esc(b.code)}</div>` : ""}
${rows}
${b.cta ? `<p style="margin:22px 0"><a href="${esc(url(b.cta.path))}" style="background:#d4af37;color:#0d0d0d;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;display:inline-block">${esc(b.cta.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:18px 28px 26px;color:#8a8473;font-size:12px;line-height:1.5;border-top:1px solid #ece6d8">${esc(s.name)}${s.address ? " · " + esc(s.address) : ""}${s.phone ? "<br>Call us: " + esc(s.phone) : ""}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [b.heading, "", ...b.paragraphs, ...(b.code ? ["", `Code: ${b.code}`] : []), ...(b.rows ?? []).map(([k, v]) => `${k}: ${v}`),
    ...(b.cta ? ["", `${b.cta.label}: ${url(b.cta.path)}`] : []), "", `${s.name}${s.phone ? " · " + s.phone : ""}`].join("\n");
  return { subject: b.subject, html, text };
}

const first = (n?: string) => (n ?? "").trim().split(/\s+/)[0] || "there";

export const TEMPLATES: Record<string, (s: Studio, p: P) => Rendered> = {
  /** Forgot password. */
  password_reset_otp: (s, p) => layout(s, {
    subject: `Your ${s.name} password reset code`, preheader: `Your code is ${p.code}`, heading: "Reset your password",
    paragraphs: [`Hi ${first(p.name)}, use this code to set a new password. It works for ${p.minutes} minutes.`, "If you didn't ask for this, ignore this email. Your password stays as it is."], code: String(p.code),
  }),

  /** New member registered at the front desk. */
  welcome: (s, p) => layout(s, {
    subject: `Welcome to ${s.name}`, preheader: "Your member account is ready", heading: `Welcome, ${first(p.name)}!`,
    paragraphs: ["Your member account is ready. Sign in to see your membership, visits, rewards and receipts.", "Your first password is shared at the front desk. You'll be asked to change it when you sign in."],
    rows: p.memberCode ? [["Member ID", String(p.memberCode)]] : [], cta: { label: "Sign in", path: "/login" },
  }),

  /** A new membership/subscription was created (payment may still be due). */
  subscription_created: (s, p) => layout(s, {
    subject: `${p.packageName}: membership created`, preheader: p.duePaise > 0 ? `Balance due ${rupees(p.duePaise)}` : "Your membership is set up",
    heading: `Your ${p.packageName} membership`,
    paragraphs: [`Hi ${first(p.name)}, we've set up your membership.`, p.duePaise > 0 ? "It becomes active once the payment is recorded at the front desk." : "It is ready to use."],
    rows: [["Package", p.packageName], ["Starts", p.startDate], ...(p.endDate ? [["Valid until", p.endDate] as [string, string]] : []), ["Price (incl. GST)", rupees(p.pricePaise)], ...(p.duePaise > 0 ? [["Balance due", rupees(p.duePaise)] as [string, string]] : [])],
    cta: { label: "View membership", path: "/member/membership" },
  }),

  /** Payment recorded: receipt/GST invoice ready. */
  invoice_issued: (s, p) => layout(s, {
    subject: `Receipt ${p.invoiceNumber} from ${s.name}`, preheader: `Receipt ${p.invoiceNumber}`, heading: "Thanks, payment received",
    paragraphs: [`Hi ${first(p.name)}, your payment has been recorded. Your GST receipt is ready to download from your account.`],
    rows: [["Receipt number", String(p.invoiceNumber)], ...(p.amountPaise ? [["Amount", rupees(p.amountPaise)] as [string, string]] : [])],
    cta: { label: "Open receipts", path: "/member/membership" },
  }),

  /** Generic member notification (membership active/cancelled, expiry reminder, announcements, achievements, friends, challenges, merch). */
  notification: (s, p) => layout(s, {
    subject: String(p.title), preheader: String(p.body ?? p.title), heading: String(p.title),
    paragraphs: [`Hi ${first(p.name)},`, ...(p.body ? [String(p.body)] : [])],
    cta: { label: "Open Zivon", path: p.link || "/member" },
  }),

  /** Scheduled weekly/monthly admin report; attachments are added by the sender. */
  report: (s, p) => layout(s, {
    subject: String(p.title), preheader: "Your report is attached", heading: String(p.title),
    paragraphs: [`Hi ${first(p.name)}, the report for ${p.period?.from} to ${p.period?.to} is attached as Excel and PDF.`, ...(p.highlights ?? []).slice(0, 8).map(String)],
    cta: { label: "Open reports", path: "/staff/reports" },
  }),
};

export function render(template: string, studio: Studio, payload: P): Rendered {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`Unknown email template: ${template}`);
  return t(studio, payload);
}

/** Sample data for the admin preview page. */
export const SAMPLES: Record<string, P> = {
  password_reset_otp: { name: "Priya Raman", code: "483920", minutes: 15 },
  welcome: { name: "Priya Raman", memberCode: "ZIV-M-0042" },
  subscription_created: { name: "Priya Raman", packageName: "3 Month Gym", startDate: "2026-12-22", endDate: "2027-03-21", pricePaise: 600000, duePaise: 300000 },
  invoice_issued: { name: "Priya Raman", invoiceNumber: "ZIV/26-27/0123", amountPaise: 300000 },
  notification: { name: "Priya Raman", title: "3 Month Gym ends on 2027-03-21", body: "Contact the front desk to renew so your visits aren't interrupted.", link: "/member/membership" },
  report: { name: "Studio Admin", title: "Zivon Fitness Studio: weekly report, 2026-12-14 to 2026-12-20", period: { from: "2026-12-14", to: "2026-12-20" }, highlights: ["Collections: Total ₹1,24,000", "Attendance: Visits 812"] },
};
