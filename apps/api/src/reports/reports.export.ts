import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Column, Report } from "./reports.defs";

const rs = (paise: number) => "Rs " + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Text form of a cell, used by the PDF and the email summary. */
export function cellText(v: string | number | null | undefined, t: Column["type"]): string {
  if (v === null || v === undefined || v === "") return "";
  if (t === "money") return rs(Number(v));
  if (t === "pct") return `${v}%`;
  return String(v);
}

export async function toXlsx(reports: Report[], studio: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = studio; wb.created = new Date();
  const used = new Set<string>();
  for (const r of reports) {
    let name = r.title.replace(/[\\/*?:[\]]/g, " ").slice(0, 28); let i = 2;
    while (used.has(name.toLowerCase())) name = `${name.slice(0, 25)} ${i++}`;
    used.add(name.toLowerCase());
    const ws = wb.addWorksheet(name);
    ws.addRow([`${studio}: ${r.title}`]).font = { bold: true, size: 14 };
    ws.addRow([r.subtitle]);
    for (const t of r.totals) {
      const row = ws.addRow([t.label, t.type === "money" ? Number(t.value) / 100 : t.value]);
      row.getCell(1).font = { bold: true };
      if (t.type === "money") row.getCell(2).numFmt = '"₹"#,##0.00';
    }
    ws.addRow([]);
    const head = ws.addRow(r.columns.map((c) => c.label));
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A68" } }; });
    for (const row of r.rows) {
      const x = ws.addRow(r.columns.map((c) => { const v = row[c.key] ?? null; return c.type === "money" && v !== null ? Number(v) / 100 : v; }));
      r.columns.forEach((c, i) => { if (c.type === "money") x.getCell(i + 1).numFmt = '"₹"#,##0.00'; });
    }
    r.columns.forEach((c, i) => { ws.getColumn(i + 1).width = Math.max(14, c.label.length + 4, ...(r.rows.slice(0, 200).map((row) => String(row[c.key] ?? "").length + 2))); });
    ws.views = [{ state: "frozen", ySplit: 4 + r.totals.length }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(reports: Report[], studio: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const width = doc.page.width - 72;
    reports.forEach((r, idx) => {
      if (idx > 0) doc.addPage();
      doc.font("Helvetica-Bold").fontSize(16).fillColor("#16264a").text(`${studio}: ${r.title}`);
      doc.font("Helvetica").fontSize(9).fillColor("#555").text(r.subtitle).moveDown(0.4);
      doc.fillColor("#000").fontSize(10);
      for (const t of r.totals) doc.font("Helvetica-Bold").text(`${t.label}: `, { continued: true }).font("Helvetica").text(cellText(t.value, t.type));
      doc.moveDown(0.8);
      const w = width / r.columns.length;
      const line = (cells: string[], bold: boolean) => {
        const y = doc.y;
        if (y > doc.page.height - 60) { doc.addPage(); }
        const yy = doc.y;
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8);
        let h = 0;
        cells.forEach((c, i) => { h = Math.max(h, doc.heightOfString(c, { width: w - 4 })); });
        cells.forEach((c, i) => doc.text(c, 36 + i * w, yy, { width: w - 4, align: r.columns[i].type === "money" || r.columns[i].type === "int" ? "right" : "left" }));
        doc.y = yy + h + 3;
        if (bold) doc.moveTo(36, doc.y).lineTo(36 + width, doc.y).strokeColor("#999").stroke().moveDown(0.2);
      };
      line(r.columns.map((c) => c.label), true);
      if (r.rows.length === 0) doc.font("Helvetica-Oblique").text("No data for this period.");
      for (const row of r.rows) line(r.columns.map((c) => cellText(row[c.key], c.type)), false);
    });
    const n = doc.bufferedPageRange().count;
    for (let i = 0; i < n; i++) { doc.switchToPage(i); doc.font("Helvetica").fontSize(7).fillColor("#777").text(`Page ${i + 1} of ${n}`, 36, doc.page.height - 28, { width, align: "right", lineBreak: false }); }
    doc.end();
  });
}
