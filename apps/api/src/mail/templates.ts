/**
 * Email templates. Pure functions: payload from email_outbox in, subject + html + text out.
 * Every template the app queues into email_outbox must be listed in TEMPLATES.
 * Email-client safe: tables and inline styles only.
 */
export interface Studio { name: string; phone: string; address: string; webUrl: string }
export interface Rendered { subject: string; html: string; text: string }
type P = Record<string, any>;
type Row = [string, string];

const INK = "#1b1813", MUTED = "#7d7666", GOLD = "#d4af37", BLACK = "#0d0d0d", CARD = "#fffdf8", LINE = "#ece5d3", SOFT = "#f7f2e4";
const SERIF = "Georgia,'Times New Roman',serif", SANS = "Helvetica,Arial,sans-serif";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Turns every YYYY-MM-DD in a string into "22 Dec 2026". */
const nice = (s: unknown) => String(s ?? "").replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => `${+d} ${MONTHS[+m - 1]} ${y}`);
const first = (n?: string) => (n ?? "").trim().split(/\s+/)[0] || "there";

/** A piece of the mail body, in both formats. */
interface Block { html: string; text: string }

const para = (t: string, center = false): Block => ({
  html: `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#3a362d;${center ? "text-align:center" : ""}">${esc(t)}</p>`, text: t + "\n",
});

const table = (title: string, rows: Row[]): Block => ({
  html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 20px;background:${SOFT};border-radius:12px"><tr><td style="padding:18px 20px">
<div style="font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#a8862a;font-weight:700;margin-bottom:6px">${esc(title)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows.map(([k, v], i) => `<tr><td style="padding:9px 12px 9px 0;${i ? `border-top:1px solid ${LINE};` : ""}font-size:13px;color:${MUTED};vertical-align:top">${esc(k)}</td><td align="right" style="padding:9px 0;${i ? `border-top:1px solid ${LINE};` : ""}font-size:14px;color:${INK};font-weight:700;word-break:break-word">${esc(v)}</td></tr>`).join("")}</table>
</td></tr></table>`,
  text: `${title}\n${rows.map(([k, v]) => `  ${k}: ${v}`).join("\n")}\n`,
});

/** Large black feature panel: the thing the mail is about. */
const panel = (kicker: string, big: string, small = "", size = 30): Block => ({
  html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 20px;background:${BLACK};border-radius:14px"><tr><td align="center" style="padding:24px 18px">
<div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#a89a6a">${esc(kicker)}</div>
<div style="margin-top:8px;font-family:${SERIF};font-size:${size}px;line-height:1.25;color:${GOLD}">${esc(big)}</div>
${small ? `<div style="margin-top:8px;font-size:13px;color:#cfc8b4">${esc(small)}</div>` : ""}
</td></tr></table>`,
  text: `${kicker}: ${big}${small ? ` (${small})` : ""}\n`,
});

const medallion = (mark: string): Block => ({
  html: `<table role="presentation" align="center" cellspacing="0" cellpadding="0" style="margin:0 auto 18px"><tr><td align="center" width="96" height="96" style="width:96px;height:96px;border-radius:48px;background:${BLACK};border:3px solid ${GOLD};font-family:${SERIF};font-size:38px;color:${GOLD}">${esc(mark)}</td></tr></table>`,
  text: "",
});

interface Mail { subject: string; preheader: string; kicker: string; heading: string; blocks: Block[]; cta?: { label: string; path: string }; optional?: boolean }

/** Shared frame: centred logo, title, body, button, studio footer. */
function layout(s: Studio, m: Mail): Rendered {
  const url = (p: string) => s.webUrl.replace(/\/$/, "") + p;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#efe9da;font-family:${SANS}">
<span style="display:none;max-height:0;overflow:hidden">${esc(m.preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#efe9da"><tr><td align="center" style="padding:22px 10px">
<table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background:${CARD};border-radius:18px;overflow:hidden">
<tr><td align="center" style="background:${BLACK};padding:28px 20px 22px"><a href="${esc(s.webUrl)}"><img src="${esc(url("/zivon-logo.png"))}" alt="${esc(s.name)}" width="130" style="display:block;margin:0 auto;width:130px;height:auto;border:0"></a></td></tr>
<tr><td style="height:3px;background:${GOLD};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 26px 8px">
<div style="text-align:center;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#a8862a;font-weight:700">${esc(m.kicker)}</div>
<h1 style="margin:8px 0 22px;text-align:center;font-family:${SERIF};font-weight:400;font-size:27px;line-height:1.3;color:${INK}">${esc(m.heading)}</h1>
${m.blocks.map((b) => b.html).join("\n")}
${m.cta ? `<p style="margin:24px 0 22px;text-align:center"><a href="${esc(url(m.cta.path))}" style="background:${GOLD};color:${BLACK};text-decoration:none;font-weight:700;font-size:14px;padding:14px 30px;border-radius:30px;display:inline-block">${esc(m.cta.label)}</a></p>` : ""}
</td></tr>
<tr><td align="center" style="background:${BLACK};padding:24px 22px;font-size:12px;line-height:1.8;color:#a9a290">
<div style="font-family:${SERIF};font-style:italic;font-size:15px;color:${GOLD};margin-bottom:8px">Fitness is a lifestyle.</div>
${esc(s.address)}<br>Open 5:30 am to 12 noon and 4 pm to 9 pm<br>Call ${esc(s.phone)}${m.optional ? `<br><br><span style="color:#7d7767">Choose which emails you get under Profile, Alerts in your account.</span>` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [m.kicker.toUpperCase(), m.heading, "", ...m.blocks.map((b) => b.text).filter(Boolean),
    ...(m.cta ? [`${m.cta.label}: ${url(m.cta.path)}`, ""] : []), "Fitness is a lifestyle.", `${s.name} · ${s.address} · ${s.phone}`].join("\n");
  return { subject: m.subject, html, text };
}

export const TEMPLATES: Record<string, (s: Studio, p: P) => Rendered> = {
  /** New member registered at the front desk: welcome, their details to check, and how to sign in. */
  welcome: (s, p) => {
    const details = ([["Name", p.name], ["Member ID", p.memberCode], ["Mobile", p.phone], ["Email", p.email], ["Date of birth", p.dob ? nice(p.dob) : ""],
      ["Gender", p.gender ? String(p.gender).replace(/^\w/, (c) => c.toUpperCase()).replace(/_/g, " ") : ""], ["Emergency contact", p.emergencyContact],
      ["Guardian", p.guardianName], ["Guardian contact", p.guardianContact]] as [string, unknown][]).filter(([, v]) => !!v).map(([k, v]) => [k, String(v)] as Row);
    return layout(s, {
      subject: `Welcome to the ${s.name} community`, preheader: "Where fitness is a lifestyle. Your sign-in and details are inside.",
      kicker: "Welcome to our community", heading: "Where fitness is a lifestyle",
      blocks: [
        para(`Hi ${first(p.name)}, we're so glad you're here. From today you're part of the ${s.name} family.`, true),
        table("How to sign in", [["Sign in with", "Member ID, mobile number or email"], ...(p.memberCode ? [["Member ID", String(p.memberCode)] as Row] : []), ["First password", "ZIVON + last 4 digits of your mobile number"], ["Example", "Mobile ending 4321 → ZIVON4321"]]),
        para("You'll be asked to set your own password the first time you sign in. Please do it soon."),
        ...(details.length ? [table("Your details", details), para("Please check these. If anything is wrong, tell us at the front desk and we'll correct it.")] : []),
        para("In your account you can see your membership, visits, streak, rewards and receipts."),
      ],
      cta: { label: "Sign in to your account", path: "/login" },
    });
  },

  /** A new membership was created (payment may still be due). */
  subscription_created: (s, p) => layout(s, {
    subject: `Your ${p.packageName} membership at ${s.name}`, preheader: p.duePaise > 0 ? `Balance due ${rupees(p.duePaise)}` : "Your membership is set up",
    kicker: "New membership", heading: `${first(p.name)}, your plan is set`,
    blocks: [
      panel("Membership pass", String(p.packageName), p.endDate ? `${nice(p.startDate)} to ${nice(p.endDate)}` : `Starts ${nice(p.startDate)}`),
      table("Summary", [["Member", String(p.name)], ["Starts", nice(p.startDate)], ...(p.endDate ? [["Valid until", nice(p.endDate)] as Row] : []), ["Price (incl. GST)", rupees(p.pricePaise)], ["Balance due", p.duePaise > 0 ? rupees(p.duePaise) : "Nothing to pay"]]),
      para(p.duePaise > 0 ? "Your membership goes live as soon as the front desk records your payment." : "You're ready to train. Scan in at the entrance when it starts."),
    ],
    cta: { label: "View my membership", path: "/member/membership" },
  }),

  /** Payment recorded: GST receipt ready. */
  invoice_issued: (s, p) => layout(s, {
    subject: `Receipt ${p.invoiceNumber} from ${s.name}`, preheader: p.amountPaise ? `${rupees(p.amountPaise)} received` : `Receipt ${p.invoiceNumber}`,
    kicker: "Payment receipt", heading: "Thank you, payment received",
    blocks: [
      ...(p.amountPaise ? [panel("Amount paid", rupees(p.amountPaise), "", 38)] : []),
      table("Receipt", ([["Receipt number", p.invoiceNumber], ["Member", p.name], ["For", p.packageName], ["Paid by", p.method ? String(p.method).replace("_", " ").replace(/^upi$/, "UPI").replace(/^\w/, (c) => c.toUpperCase()) : ""],
        ["Balance due", p.duePaise === undefined ? "" : p.duePaise > 0 ? rupees(p.duePaise) : "Nil"]] as [string, unknown][]).filter(([, v]) => !!v).map(([k, v]) => [k, String(v)] as Row)),
      para("Your GST receipt is in your account. Sign in to download the PDF any time."),
    ],
    cta: { label: "Download receipt", path: "/member/membership" },
  }),

  /** Forgot password. */
  password_reset_otp: (s, p) => layout(s, {
    subject: `${p.code} is your ${s.name} reset code`, preheader: `Works for ${p.minutes} minutes`,
    kicker: "Password reset", heading: "Let's get you back in",
    blocks: [
      para(`Hi ${first(p.name)}, enter this code on the reset page and choose a new password.`, true),
      panel("Your code", String(p.code).split("").join(" "), `Valid for ${p.minutes} minutes, one use only`, 36),
      para("Didn't ask for this? Ignore this mail and your password stays as it is. Never share the code, not even with studio staff.", true),
    ],
  }),

  /** Member notifications. Each type has its own design. */
  notification: (s, p) => {
    const n = first(p.name), title = nice(p.title), body = p.body ? nice(p.body) : "", path = p.link || "/member", t = String(p.type ?? "");
    const mail = (kicker: string, heading: string, blocks: Block[], label: string, subject = title) =>
      layout(s, { subject, preheader: body || title, kicker, heading, blocks, cta: { label, path }, optional: true });

    if (t === "membership") {
      if (/cancelled/i.test(title)) return mail("Membership update", title, [para(`Hi ${n}, we've updated your membership.`), ...(body ? [para(body)] : []), para("If this wasn't expected, drop by the front desk or call us and we'll sort it out together.")], "View membership");
      const name = title.replace(/ is active$/i, "");
      return mail("Membership active", "Time to train", [panel("Now active", name, body.replace(/\.$/, "")), para(`Hi ${n}, you're all set. Scan in at the entrance on your next visit. See you on the floor.`, true)], "View membership");
    }
    if (t === "expiry") {
      const [, name, date] = title.match(/^(.*) ends on (.*)$/) ?? [];
      return mail("Renewal reminder", "Don't let your streak stop", [panel(name ? `${name} ends on` : "Ending soon", date || title, "", 34), para(`Hi ${n}, a quick heads-up. Renew at the front desk any time we're open and carry on without missing a day.`, true)], "See my membership");
    }
    if (t === "announcement") return mail("From the studio", title, [para(`Hi ${n},`), ...body.split(/\n+/).filter(Boolean).map((x) => para(x)), para(`Team ${s.name}`)], "Open my account", `${s.name}: ${title}`);
    if (t === "achievement") {
      const level = title.match(/level (\d+)/i)?.[1];
      if (level) return mail("Level up", `Nicely done, ${n}`, [medallion(level), para(`You reached level ${level}. Every visit got you here.`, true)], "See my rewards");
      return mail("Achievement unlocked", title.replace(/^Achievement:\s*/i, ""), [medallion("★"), ...(body ? [para(body, true)] : []), para(`Well earned, ${n}. The next one is closer than you think.`, true)], "See my achievements");
    }
    if (t === "friend") return mail("Friends", title, [medallion((title.trim()[0] || "Z").toUpperCase()), para(`Hi ${n}, training is better with company.`, true)], "Open friends");
    if (t === "challenge") {
      const done = /^You completed (.*)$/.exec(title);
      if (done) return mail("Challenge complete", `You did it, ${n}`, [panel("Completed", done[1], body), para("Take a bow, then pick your next challenge.", true)], "See challenges");
      return mail("Challenge update", title, [para(`Hi ${n},`), ...(body ? [para(body)] : [])], "See challenges");
    }
    if (t === "merch") {
      const cancelled = /cancelled/i.test(title);
      return mail(cancelled ? "Order cancelled" : "Ready for pickup", title, [para(`Hi ${n},`), ...(body ? [para(body)] : []), ...(cancelled ? [] : [panel("Collect at", "Front desk", "Show your member ID")])], "See my orders");
    }
    return mail("Zivon", title, [para(`Hi ${n},`), ...(body ? [para(body)] : [])], "Open my account");
  },

  /** Scheduled weekly/monthly admin report; attachments are added by the sender. */
  report: (s, p) => layout(s, {
    subject: String(p.title), preheader: "Your report is attached", kicker: "Studio report",
    heading: `${nice(p.period?.from)} to ${nice(p.period?.to)}`,
    blocks: [
      para(`Hi ${first(p.name)}, here are the highlights. The full report is attached as Excel and PDF.`, true),
      table("Highlights", (p.highlights ?? []).slice(0, 12).map((h: string) => { const i = h.lastIndexOf(" "); return [h.slice(0, i), h.slice(i + 1)] as Row; })),
    ],
    cta: { label: "Open reports", path: "/staff/reports" },
  }),
};

export function render(template: string, studio: Studio, payload: P): Rendered {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`Unknown email template: ${template}`);
  return t(studio, payload);
}

const who = "Priya Raman";
/** Sample data for the admin preview page. Keys are "template" or "template.variant". */
export const SAMPLES: Record<string, P> = {
  welcome: { name: who, memberCode: "ZIV-M-0042", phone: "9876543210", email: "priya@example.com", dob: "1996-04-12", gender: "female", emergencyContact: "Raman, 9876500000" },
  subscription_created: { name: who, packageName: "3 Month Gym", startDate: "2026-12-22", endDate: "2027-03-21", pricePaise: 600000, duePaise: 300000 },
  invoice_issued: { name: who, invoiceNumber: "ZIV/26-27/0123", amountPaise: 300000, packageName: "3 Month Gym", method: "upi", duePaise: 300000 },
  password_reset_otp: { name: who, code: "483920", minutes: 15 },
  "notification.active": { name: who, type: "membership", title: "3 Month Gym is active", body: "Valid until 2027-03-21.", link: "/member/membership" },
  "notification.cancelled": { name: who, type: "membership", title: "3 Month Gym was cancelled", body: "A refund of ₹3,000 was issued.", link: "/member/membership" },
  "notification.expiry": { name: who, type: "expiry", title: "3 Month Gym ends on 2027-03-21", link: "/member/membership" },
  "notification.announcement": { name: who, type: "announcement", title: "Pongal holiday timings", body: "The studio is open only in the morning on 15 January.", link: "/member" },
  "notification.achievement": { name: who, type: "achievement", title: "Achievement: 50 visits", body: "You have trained with us 50 times.", link: "/member/achievements" },
  "notification.level": { name: who, type: "achievement", title: "You reached level 7", link: "/member/rewards" },
  "notification.friend": { name: who, type: "friend", title: "Karthik S sent you a friend request", link: "/member/friends" },
  "notification.challenge": { name: who, type: "challenge", title: "You completed December Consistency", body: "You earned 200 XP and 100 coins.", link: "/member/challenges" },
  "notification.merch": { name: who, type: "merch", title: "Zivon Tee is ready", body: "Order M-0012 is waiting at the front desk.", link: "/member/rewards?tab=orders" },
  report: { name: "Studio Admin", title: "Zivon Fitness Studio: weekly report, 2026-12-14 to 2026-12-20", period: { from: "2026-12-14", to: "2026-12-20" }, highlights: ["Collections: Total ₹1,24,000", "Attendance: Visits 812"] },
};
