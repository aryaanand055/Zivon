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

// Standard PDF fonts have no rupee glyph, so amounts are written "Rs 1,234.00".
const money = (paise: number) => "Rs " + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export function renderInvoice(d: InvoiceData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.font("Helvetica-Bold").fontSize(18).text(d.studio.name);
    doc.font("Helvetica").fontSize(9).fillColor("#555");
    if (d.studio.address) doc.text(d.studio.address);
    if (d.studio.phone) doc.text(`Phone: ${d.studio.phone}`);
    doc.text(`GSTIN: ${d.invoice.gstin || "not set"}   ${d.codeLabel ?? "SAC"}: ${d.invoice.sac}`);
    doc.moveDown(1).fillColor("#000").font("Helvetica-Bold").fontSize(14).text("TAX INVOICE");
    doc.font("Helvetica").fontSize(10)
      .text(`Invoice no: ${d.invoice.number}`).text(`Date: ${fmtDate(d.invoice.issuedAt)}`);
    if (d.voided) doc.fillColor("#b42318").font("Helvetica-Bold").text(`VOID${d.voided.reason ? ` - ${d.voided.reason}` : ""}`).fillColor("#000").font("Helvetica");

    doc.moveDown().font("Helvetica-Bold").text("Billed to").font("Helvetica")
      .text(`${d.member.name}${d.member.code ? ` (${d.member.code})` : ""}`).text(`Phone: ${d.member.phone}`);

    doc.moveDown().font("Helvetica-Bold").text("Item").font("Helvetica").text(d.item.name);
    if (d.item.terms) doc.fillColor("#555").text(d.item.terms).fillColor("#000");

    const row = (label: string, value: string, bold = false) => {
      const y = doc.y;
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").text(label, 48, y, { width: 330 }).text(value, 380, y, { width: 167, align: "right" });
    };
    doc.moveDown();
    row("Price (GST included)", money(d.item.originalPaise));
    if (d.item.discountLabel) row(`Discount (${d.item.discountLabel})`, "- " + money(d.item.originalPaise - d.item.finalPaise));
    row("Amount payable", money(d.item.finalPaise), true);
    doc.moveDown(0.5);
    const half = d.invoice.gstRateBp / 200;
    row("Taxable value of this payment", money(d.invoice.taxablePaise));
    row(`CGST @ ${half}%`, money(d.invoice.cgstPaise));
    row(`SGST @ ${half}%`, money(d.invoice.sgstPaise));
    row("Paid now", money(d.invoice.totalPaise), true);
    doc.moveDown(0.5);
    row(`Payment method`, `${d.payment.method}${d.payment.reference ? ` / ${d.payment.reference}` : ""}`);
    row("Received on", fmtDate(d.payment.receivedAt));
    row("Total paid to date", money(d.paidToDatePaise));
    row("Balance due", money(d.balancePaise), true);

    doc.moveDown(2).fontSize(8).fillColor("#777").text("Prices include GST. This is a computer-generated invoice.");
    doc.end();
  });
}
