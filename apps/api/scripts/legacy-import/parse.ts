// Reads the old gym software's "all details report". It is an HTML table saved with an .xls extension: one row per
// membership purchase (with its single payment), not one row per member.
export type LegacyRow = {
  sr: string; machineId: string; memberNo: string; registerId: string; packageName: string; name: string; gender: string;
  email: string; mobile: string; birthday: string; joining: string; expire: string; packageAmount: string;
  received: string; paidBy: string; remark: string; receiptDate: string;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

const REQUIRED = {
  sr: "Sr No.", machineId: "Machine ID", memberNo: "Member ID", registerId: "Register ID", packageName: "Package Type", name: "Name",
  gender: "Gender", email: "Email", mobile: "Mobile", birthday: "Birthday", joining: "Joining Date", expire: "Expire Date",
  packageAmount: "Package Amount", received: "Receive Amount", paidBy: "Paid by", remark: "Remark", receiptDate: "Reciept Date",
} as const;

export function parseReport(html: string): { rows: LegacyRow[]; headerProblems: string[] } {
  const trs = html.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  const cells = (tr: string) => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
  if (!trs.length) return { rows: [], headerProblems: ["No table rows found. Is this the all-details report?"] };
  const header = cells(trs[0]);
  const idx: Record<string, number> = {};
  const problems: string[] = [];
  for (const [k, h] of Object.entries(REQUIRED)) {
    const i = header.indexOf(h);
    if (i < 0) problems.push(`Missing column "${h}"`); else idx[k] = i;
  }
  if (problems.length) return { rows: [], headerProblems: problems };
  const rows = trs.slice(1).map((tr) => {
    const c = cells(tr);
    return Object.fromEntries(Object.keys(REQUIRED).map((k) => [k, c[idx[k]] ?? ""])) as LegacyRow;
  });
  return { rows, headerProblems: [] };
}
