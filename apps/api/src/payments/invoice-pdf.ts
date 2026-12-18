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

    // One type scale for the whole document: 16 for the two headings, 10 for content, 8.5 for captions. Bold only marks the names and the two totals that matter.
    const L = 48, R = 547, W = R - L, DISPLAY = 16, BODY = 10, CAP = 8.5;
    type Al = "left" | "right";
    const t = (text: string, x: number, y: number, o: { w?: number; bold?: boolean; size?: number; color?: string; align?: Al } = {}) =>
      doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(o.size ?? BODY).fillColor(o.color ?? INK).text(text, x, y, { width: o.w ?? 220, align: o.align ?? "left" });
    const cap = (text: string, x: number, y: number, w = 200, align: Al = "left") => t(text, x, y, { size: CAP, color: MUTE, w, align });
    const rule = (y: number, strong = false) => doc.moveTo(L, y).lineTo(R, y).lineWidth(strong ? 0.9 : 0.5).strokeColor(strong ? INK : LINE).stroke();
    const num = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // Header: logo and studio on the left, document title on the right
    doc.rect(0, 0, 595, 4).fill(GOLD);
    if (LOGO) doc.image(LOGO, L, 24, { width: 72 });
    const tx = LOGO ? L + 88 : L;
    t(d.studio.name, tx, 32, { bold: true, size: DISPLAY, w: 280 });
    let y = 54;
    for (const line of [d.studio.address, d.studio.phone ? `Phone ${d.studio.phone}` : "", `GSTIN ${d.invoice.gstin || "not set"}   ·   ${d.codeLabel ?? "SAC"} ${d.invoice.sac}`].filter(Boolean)) { cap(line, tx, y, 290); y += 12; }
    t("Tax invoice", 330, 32, { size: DISPLAY, w: 217, align: "right" });
    cap("Payment receipt", 330, 54, 217, "right");
    rule(112, true);

    if (d.voided) {
      doc.save().rotate(-28, { origin: [300, 430] }).font("Helvetica-Bold").fontSize(120).fillColor("#999999").fillOpacity(0.12).text("VOID", 110, 330, { lineBreak: false }).restore();
      t(`Void${d.voided.reason ? `: ${d.voided.reason}` : ""}`, L, 120, { bold: true, w: W });
    }
    const o = d.voided ? 24 : 0;

    // Document facts in one row
    const method = d.payment.method === "upi" ? "UPI" : d.payment.method.charAt(0).toUpperCase() + d.payment.method.slice(1);
    const fy = 128 + o;
    [["Receipt no.", d.invoice.number], ["Date", fmtDate(d.invoice.issuedAt)], ["Payment mode", method], ["Reference", d.payment.reference || "None"]].forEach(([k, v], i) => {
      const x = L + i * 128; cap(k, x, fy, 120); t(v, x, fy + 12, { w: 120 });
    });
    rule(fy + 44);

    // Parties
    const py = fy + 60;
    cap("Billed to", L, py); cap("Membership", 310, py);
    t(d.member.name, L, py + 14, { bold: true, w: 240 });
    let ly = py + 28;
    if (d.member.code) { t(`Member ID ${d.member.code}`, L, ly, { color: MUTE, w: 240 }); ly += 14; }
    t(`Phone ${d.member.phone}`, L, ly, { color: MUTE, w: 240 });
    t(d.item.name, 310, py + 14, { bold: true, w: R - 310 });
    let my = py + 28;
    if (d.item.terms) { t(d.item.terms, 310, my, { color: MUTE, w: R - 310 }); my += doc.heightOfString(d.item.terms, { width: R - 310 }) + 2; }
    if (d.item.discountLabel) t(`Discount (${d.item.discountLabel}): Rs ${num(d.item.originalPaise - d.item.finalPaise)} off`, 310, my, { color: MUTE, w: R - 310 });
    rule(py + 72);

    // Account, one column of figures aligned on the right
    let ty = py + 88;
    cap("Description", L, ty, 300); cap("Amount (Rs)", R - 120, ty, 120, "right");
    ty += 16; rule(ty);
    const row = (k: string, v: string, h: number, bold = false) => { t(k, L, ty + 8, { bold, w: 380 }); t(v, R - 120, ty + 8, { bold, w: 120, align: "right" }); ty += h; };
    row("Package price, GST included", num(d.item.finalPaise), 28);
    const half = d.invoice.gstRateBp / 200;
    row("Amount received", num(d.invoice.totalPaise), 22, true);
    cap(`Includes taxable value ${num(d.invoice.taxablePaise)}, CGST @ ${half}% ${num(d.invoice.cgstPaise)} and SGST @ ${half}% ${num(d.invoice.sgstPaise)}`, L, ty + 2, W);
    ty += 24; rule(ty);
    row("Total received to date", num(d.paidToDatePaise), 28);
    rule(ty, true);
    row(d.balancePaise > 0 ? "Balance due" : "Balance", d.balancePaise > 0 ? num(d.balancePaise) : "Paid in full", 28, true);
    rule(ty, true);

    // Signature
    const sy = ty + 64;
    doc.moveTo(R - 160, sy).lineTo(R, sy).lineWidth(0.5).strokeColor(MUTE).stroke();
    cap(`For ${d.studio.name}`, R - 160, sy + 6, 160, "right"); cap("Authorised signatory", R - 160, sy + 18, 160, "right");

    // Footer
    const ft = 780;
    rule(ft);
    cap("Prices include GST. This is a computer-generated invoice.", L, ft + 10, W);
    doc.end();
  });
}
