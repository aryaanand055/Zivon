import PDFDocument from "pdfkit";

export interface InvoiceData {
  studio: { name: string; address: string; phone: string; gstin: string; sac: string };
  invoice: { number: string; issuedAt: Date; gstRateBp: number; taxablePaise: number; cgstPaise: number; sgstPaise: number; totalPaise: number; gstin: string; sac: string };
  voided: { reason: string | null } | null;
  member: { name: string; code: string | null; phone: string };
  item: { name: string; terms: string; originalPaise: number; discountLabel: string | null; finalPaise: number };
  payment: { method: string; reference: string | null; receivedAt: Date };
  paidToDatePaise: number;
  balancePaise: number;
  /** "SAC" for services (default) or "HSN" for goods. */
  codeLabel?: string;
}

import { existsSync } from "fs";
import { join } from "path";

// Standard PDF fonts have no rupee glyph, so amounts are written "Rs 1,234.00".
const money = (paise: number) => "Rs " + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

const GOLD = "#c9a24a", DEEP = "#7a5c1c", INK = "#1c1a16", MUTE = "#6f6a5c", LINE = "#dedbd2";
// The logo ships with the API (apps/api/assets), found from both the compiled and the source layout.
const LOGO = [join(__dirname, "../../assets/zivon-logo.png"), join(__dirname, "../../../assets/zivon-logo.png"), join(process.cwd(), "assets/zivon-logo.png"), join(process.cwd(), "apps/api/assets/zivon-logo.png")].find((f) => existsSync(f));

export function renderInvoice(d: InvoiceData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Invoice ${d.invoice.number}`, Author: d.studio.name } });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const L = 48, R = 547, W = R - L;
    type Al = "left" | "right";
    const t = (text: string, x: number, y: number, o: { w?: number; bold?: boolean; size?: number; color?: string; align?: Al } = {}) =>
      doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(o.size ?? 10).fillColor(o.color ?? INK).text(text, x, y, { width: o.w ?? 220, align: o.align ?? "left" });
    const cap = (text: string, x: number, y: number, w = 200, align: Al = "left") => t(text, x, y, { size: 8.5, color: MUTE, w, align });
    const rule = (y: number) => doc.moveTo(L, y).lineTo(R, y).lineWidth(0.6).strokeColor(LINE).stroke();

    // Header: logo and studio on the left, document title on the right
    doc.rect(0, 0, 595, 6).fill(GOLD);
    if (LOGO) doc.image(LOGO, L, 28, { width: 84 });
    const tx = LOGO ? L + 100 : L;
    t(d.studio.name, tx, 40, { bold: true, size: 19, w: 260 });
    let y = 64;
    for (const line of [d.studio.address, d.studio.phone ? `Phone ${d.studio.phone}` : "", `GSTIN ${d.invoice.gstin || "not set"}   ·   ${d.codeLabel ?? "SAC"} ${d.invoice.sac}`].filter(Boolean)) { t(line, tx, y, { size: 8.5, color: MUTE, w: 270 }); y += 12; }
    t("Tax invoice", 330, 40, { bold: true, size: 17, w: 217, align: "right" });
    t("Payment receipt", 330, 60, { size: 9, color: MUTE, w: 217, align: "right" });
    t(d.invoice.number, 330, 80, { bold: true, size: 10.5, w: 217, align: "right" });
    t(fmtDate(d.invoice.issuedAt), 330, 96, { size: 9, color: MUTE, w: 217, align: "right" });
    rule(128);

    if (d.voided) {
      doc.save().rotate(-28, { origin: [300, 430] }).font("Helvetica-Bold").fontSize(120).fillColor("#999999").fillOpacity(0.12).text("VOID", 110, 330, { lineBreak: false }).restore();
      t(`Void${d.voided.reason ? `: ${d.voided.reason}` : ""}`, L, 140, { bold: true, size: 10, w: W });
    }

    // The payment is the headline: amount on the left, how it was paid on the right
    const hy = d.voided ? 168 : 148;
    cap("Payment received", L, hy);
    t(money(d.invoice.totalPaise), L, hy + 14, { bold: true, size: 28, w: 300 });
    const method = d.payment.method === "upi" ? "UPI" : d.payment.method.charAt(0).toUpperCase() + d.payment.method.slice(1);
    const pair = (k: string, v: string, yy: number) => { cap(k, 360, yy, 80); t(v, 420, yy - 1, { size: 9.5, w: R - 420, align: "right" }); };
    pair("Mode", method, hy + 4); pair("Received on", fmtDate(d.payment.receivedAt), hy + 22);
    if (d.payment.reference) pair("Reference", d.payment.reference, hy + 40);
    rule(hy + 64);

    // Who paid, and for what: one package per receipt
    const wy = hy + 80;
    cap("Billed to", L, wy); cap("Membership", 310, wy);
    t(d.member.name, L, wy + 16, { bold: true, size: 12, w: 240 });
    if (d.member.code) t(`Member ID ${d.member.code}`, L, wy + 34, { size: 9.5, color: MUTE });
    t(`Phone ${d.member.phone}`, L, wy + 48, { size: 9.5, color: MUTE });
    t(d.item.name, 310, wy + 16, { bold: true, size: 12, w: R - 310 });
    let my = wy + 34;
    if (d.item.terms) { t(d.item.terms, 310, my, { size: 9.5, color: MUTE, w: R - 310 }); my += doc.heightOfString(d.item.terms, { width: R - 310 }) + 4; }
    if (d.item.discountLabel) t(`Discount (${d.item.discountLabel}): Rs ${((d.item.originalPaise - d.item.finalPaise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })} off`, 310, my, { size: 9.5, color: MUTE, w: R - 310 });
    const sy = wy + 84;
    rule(sy);

    // Position of this membership's account, three figures in one row
    const cell = (k: string, v: string, i: number, bold = false) => { const x = L + i * 168; cap(k, x, sy + 16, 160); t(v, x, sy + 30, { size: 14, bold, w: 160 }); };
    cell("Package price (GST included)", money(d.item.finalPaise), 0);
    cell("Paid to date", money(d.paidToDatePaise), 1);
    cell(d.balancePaise > 0 ? "Balance due" : "Balance", d.balancePaise > 0 ? money(d.balancePaise) : "Paid in full", 2, true);
    rule(sy + 64);

    // Tax breakup of this payment, quiet
    const half = d.invoice.gstRateBp / 200;
    const gy = sy + 80;
    const small = (k: string, v: string, i: number) => { const x = L + i * 168; cap(k, x, gy, 160); t(v, x, gy + 13, { size: 9.5, color: MUTE, w: 160 }); };
    small("Taxable value of this payment", money(d.invoice.taxablePaise), 0);
    small(`CGST @ ${half}%`, money(d.invoice.cgstPaise), 1);
    small(`SGST @ ${half}%`, money(d.invoice.sgstPaise), 2);

    // Footer
    const fy = 770;
    rule(fy);
    t("Prices include GST. This is a computer-generated invoice and needs no signature.", L, fy + 12, { size: 8, color: MUTE, w: W });
    doc.end();
  });
}
