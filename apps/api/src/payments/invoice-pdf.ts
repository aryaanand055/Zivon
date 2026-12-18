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

const GOLD = "#c9a24a", DEEP = "#7a5c1c", INK = "#1c1a16", MUTE = "#6f6a5c", LINE = "#e3d8b8", WASH = "#f4ecd3", BRICK = "#a9442f", SAGE = "#4f7048";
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
    const label = (t: string, x: number, y: number, w = 200) => doc.font("Helvetica-Bold").fontSize(7.5).fillColor(MUTE).text(t.toUpperCase(), x, y, { width: w, characterSpacing: 1 });
    const val = (t: string, x: number, y: number, o: { w?: number; bold?: boolean; size?: number; color?: string; align?: "left" | "right" } = {}) =>
      doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(o.size ?? 10).fillColor(o.color ?? INK).text(t, x, y, { width: o.w ?? 220, align: o.align ?? "left" });

    // Header: logo and studio on the left, document title on the right
    doc.rect(0, 0, 595, 6).fill(GOLD);
    if (LOGO) doc.image(LOGO, L, 30, { width: 84 });
    const tx = LOGO ? L + 100 : L;
    val(d.studio.name, tx, 40, { bold: true, size: 19, w: 260 });
    let y = 64;
    for (const line of [d.studio.address, d.studio.phone ? `Phone ${d.studio.phone}` : "", `GSTIN ${d.invoice.gstin || "not set"}   ·   ${d.codeLabel ?? "SAC"} ${d.invoice.sac}`].filter(Boolean)) { val(line, tx, y, { size: 8.5, color: MUTE, w: 270 }); y += 12.5; }
    val("TAX INVOICE", 330, 40, { bold: true, size: 17, color: DEEP, w: 217, align: "right" });
    val("Payment receipt", 330, 61, { size: 9, color: MUTE, w: 217, align: "right" });
    val(d.invoice.number, 330, 80, { bold: true, size: 10.5, w: 217, align: "right" });
    val(fmtDate(d.invoice.issuedAt), 330, 95, { size: 9, color: MUTE, w: 217, align: "right" });
    doc.moveTo(L, 128).lineTo(R, 128).lineWidth(1.2).strokeColor(GOLD).stroke();

    if (d.voided) {
      doc.save().rotate(-28, { origin: [300, 430] }).font("Helvetica-Bold").fontSize(120).fillColor("#b42318").fillOpacity(0.1).text("VOID", 110, 360, { lineBreak: false }).restore();
      doc.rect(L, 138, W, 22).fill("#fbe9e7"); val(`VOID${d.voided.reason ? `  ·  ${d.voided.reason}` : ""}`, L + 12, 144, { bold: true, size: 9, color: "#b42318", w: W - 24 });
    }

    // Billed to and payment details
    const top = d.voided ? 176 : 150;
    label("Billed to", L, top); label("Payment", 310, top);
    val(d.member.name, L, top + 14, { bold: true, size: 12, w: 240 });
    val(`${d.member.code ? `Member ID ${d.member.code}` : ""}`, L, top + 31, { size: 9.5, color: MUTE });
    val(`Phone ${d.member.phone}`, L, top + 45, { size: 9.5, color: MUTE });
    const method = d.payment.method === "upi" ? "UPI" : d.payment.method.charAt(0).toUpperCase() + d.payment.method.slice(1);
    const pair = (k: string, v: string, yy: number) => { val(k, 310, yy, { size: 9.5, color: MUTE, w: 100 }); val(v, 400, yy, { size: 9.5, w: 147, align: "right" }); };
    pair("Mode", method, top + 14); pair("Received on", fmtDate(d.payment.receivedAt), top + 31);
    if (d.payment.reference) pair("Reference", d.payment.reference, top + 48);

    // Item table
    let ty = top + 82;
    doc.rect(L, ty, W, 24).fill(WASH);
    label("Description", L + 12, ty + 8); doc.font("Helvetica-Bold").fontSize(7.5).fillColor(MUTE).text("AMOUNT", R - 132, ty + 8, { width: 120, align: "right", characterSpacing: 1 });
    ty += 24;
    val(d.item.name, L + 12, ty + 14, { bold: true, size: 11, w: 330 });
    if (d.item.terms) val(d.item.terms, L + 12, ty + 31, { size: 9, color: MUTE, w: 340 });
    val(money(d.item.originalPaise), R - 132, ty + 14, { size: 10.5, w: 120, align: "right" });
    ty += d.item.terms ? 58 : 44;
    doc.moveTo(L, ty).lineTo(R, ty).lineWidth(0.6).strokeColor(LINE).stroke();

    // Totals, right-aligned block
    const bx = 318, bw = R - bx;
    let by = ty + 16;
    const line = (k: string, v: string, o: { bold?: boolean; color?: string; size?: number } = {}) => {
      val(k, bx, by, { w: 150, size: o.size ?? 9.5, bold: o.bold, color: o.color ?? INK }); val(v, bx + 100, by, { w: bw - 100, size: o.size ?? 9.5, bold: o.bold, color: o.color ?? INK, align: "right" }); by += 18; };
    if (d.item.discountLabel) { line("Discount", `- ${money(d.item.originalPaise - d.item.finalPaise)}`, { color: SAGE }); }
    line("Amount payable (GST included)", money(d.item.finalPaise), { bold: true });
    by += 2; doc.moveTo(bx, by).lineTo(R, by).lineWidth(0.6).strokeColor(LINE).stroke(); by += 10;
    const half = d.invoice.gstRateBp / 200;
    line("Taxable value of this payment", money(d.invoice.taxablePaise), { color: MUTE, size: 9 });
    line(`CGST @ ${half}%`, money(d.invoice.cgstPaise), { color: MUTE, size: 9 });
    line(`SGST @ ${half}%`, money(d.invoice.sgstPaise), { color: MUTE, size: 9 });
    by += 6;
    doc.rect(bx, by, bw, 40).fill("#241d10");
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(GOLD).text("PAID NOW", bx + 14, by + 8, { characterSpacing: 1.2 });
    doc.font("Helvetica-Bold").fontSize(17).fillColor("#ffffff").text(money(d.invoice.totalPaise), bx + 14, by + 17, { width: bw - 28, align: "right" });
    by += 40 + 14;
    line("Total paid to date", money(d.paidToDatePaise));
    const due = d.balancePaise > 0;
    doc.rect(bx, by - 2, bw, 22).fill(due ? "#f8e7e2" : "#e4eddf");
    val(due ? "Balance due" : "Paid in full", bx + 10, by + 4, { bold: true, size: 10, color: due ? BRICK : SAGE, w: 150 });
    val(money(d.balancePaise), bx + 100, by + 4, { bold: true, size: 10, color: due ? BRICK : SAGE, w: bw - 110, align: "right" });

    // Footer
    const fy = 770;
    doc.moveTo(L, fy).lineTo(R, fy).lineWidth(0.6).strokeColor(LINE).stroke();
    val("Prices include GST. This is a computer-generated invoice and needs no signature.", L, fy + 12, { size: 8, color: MUTE, w: W });
    val(`Thank you for training with ${d.studio.name}.`, L, fy + 26, { size: 8, color: DEEP, w: W });
    doc.end();
  });
}
