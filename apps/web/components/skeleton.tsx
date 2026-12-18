// Loading placeholders. Pages show these until their data arrives, then swap in the real content.
export const Bar = ({ w = "100%", h = 14, mt = 0 }: { w?: number | string; h?: number; mt?: number }) =>
  <span className="skel" aria-hidden="true" style={{ display: "block", width: w, height: h, marginTop: mt }} />;

const WIDTHS = ["62%", "40%", "74%", "52%", "34%", "58%"];

/** A number that is still loading: one block per digit, with the commas and the rupee mark in their places, so it reads as a figure of that size. */
export function NumSkel({ chars, size = 30, align = "left" }: { chars: string; size?: number; align?: "left" | "right" }) {
  return (<span className="skel-num" aria-hidden="true" style={{ justifyContent: align === "right" ? "flex-end" : "flex-start", height: size }}>
    {[...chars].map((c, i) => c === "," || c === "." ? <i key={i} className="skel dot" style={{ width: Math.max(3, size / 8), height: Math.max(3, size / 8) }} />
      : c === "₹" ? <i key={i} className="skel" style={{ width: size * 0.4, height: size * 0.62, opacity: 0.6 }} />
      : <i key={i} className="skel" style={{ width: size * 0.54, height: size * 0.72 }} />)}
  </span>);
}

/** What a table column holds, guessed from its title, so each placeholder looks like what is coming. */
type Kind = "text" | "name" | "money" | "count" | "date" | "pill" | "chips" | "action" | "code";
const kindOf = (h: string): Kind => {
  const t = h.trim().toLowerCase();
  if (!t) return "action";
  if (/(price|amount|due|balance|total|paid)/.test(t)) return "money";
  if (/(enrolled|clients|sessions|goal|reward|joined|count|visits)/.test(t)) return "count";
  if (/(date|^in$|^out$|ends|since|login|shown|received|time)/.test(t)) return "date";
  if (/status|role|method/.test(t)) return "pill";
  if (/memberships/.test(t)) return "chips";
  if (/(member id|device id|invoice|code)/.test(t)) return "code";
  if (/^(name|member|title|client|package|item)$/.test(t)) return "name";
  return "text";
};
const SEQ = [0.62, 0.78, 0.5, 0.7, 0.56, 0.84];
function Cell({ kind, r }: { kind: Kind; r: number }) {
  const f = SEQ[r % SEQ.length];
  switch (kind) {
    case "money": return <span style={{ display: "flex", justifyContent: "flex-end" }}><NumSkel chars={["₹1,200", "₹12,500", "₹2,500", "₹21,000"][r % 4]} size={16} align="right" /></span>;
    case "count": return <span style={{ display: "flex", justifyContent: "flex-end" }}><NumSkel chars={["12", "3", "48", "7"][r % 4]} size={16} align="right" /></span>;
    case "date": return <Bar w={`${Math.round(60 + f * 25)}%`} h={12} />;
    case "pill": return <span className="skel pill" aria-hidden="true" style={{ display: "block", width: 58, height: 20 }} />;
    case "chips": return <span style={{ display: "flex", gap: 6 }}>{Array.from({ length: 1 + (r % 3) }, (_, i) => <span key={i} className="skel" aria-hidden="true" style={{ width: 38, height: 20 }} />)}</span>;
    case "action": return <span className="skel" aria-hidden="true" style={{ display: "block", width: 44, height: 14, marginLeft: "auto" }} />;
    case "code": return <span className="skel" aria-hidden="true" style={{ display: "block", width: 68, height: 18 }} />;
    case "name": return <Bar w={`${Math.round(40 + f * 45)}%`} h={14} />;
    default: return <Bar w={`${Math.round(35 + f * 45)}%`} h={12} />;
  }
}

/** A table that is still loading. With `head`, the column titles are real and each cell is a placeholder shaped like its column (text, figure, date, tag). */
export function TableSkel({ cols = 5, rows = 8, head }: { cols?: number; rows?: number; head?: string[] }) {
  const n = head ? head.length : cols;
  if (head) return (
    <table role="status" aria-label="Loading"><thead><tr>{head.map((h, i) => <th key={i} className={kindOf(h) === "money" || kindOf(h) === "count" ? "amt" : undefined}>{h}</th>)}</tr></thead>
      <tbody>{Array.from({ length: rows }, (_, r) => <tr key={r}>{head.map((h, c) => <td key={c} className={kindOf(h) === "money" || kindOf(h) === "count" ? "amt" : undefined}><Cell kind={kindOf(h)} r={r + c} /></td>)}</tr>)}</tbody></table>);
  return (
    <div className="sk-table" role="status" aria-label="Loading">
      <div className="sk-row head">{Array.from({ length: n }, (_, c) => <Bar key={c} w="46%" h={10} />)}</div>
      {Array.from({ length: rows }, (_, r) => (
        <div className="sk-row" key={r} style={{ ["--i" as string]: r }}>
          {Array.from({ length: n }, (_, c) => <Bar key={c} w={WIDTHS[(r + c * 2) % WIDTHS.length]} />)}
        </div>))}
    </div>
  );
}

/** A short list of rows that is still loading: a name, an optional tag, and a figure or note on the right. */
export function ListSkel({ rows = 3, tag = false, right = "note" }: { rows?: number; tag?: boolean; right?: "note" | "money" | "count" }) {
  return (<ul className="roster" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => (
    <li key={i}><span className="name"><Bar w={`${58 - i * 9}%`} h={14} /></span>
      {tag && <span className="skel" aria-hidden="true" style={{ display: "block", width: 40, height: 20 }} />}
      {right === "note" ? <Bar w={56} h={12} /> : <NumSkel chars={right === "money" ? ["₹14,000", "₹12,500", "₹8,000"][i % 3] : ["61", "48", "34"][i % 3]} size={14} align="right" />}</li>))}</ul>);
}

/** The three-ring dial that is still loading: empty rings at the real sizes, breathing slowly. */
export function DialSkel() {
  return (<svg className="dial skel-dial" viewBox="0 0 400 400" role="status" aria-label="Loading"><g transform="translate(200 200)" fill="none" strokeWidth="26">
    <circle r="62" /><circle r="108" /><circle r="154" /></g>
    <rect x="178" y="188" width="44" height="22" rx="3" className="skel-fill" /><rect x="170" y="216" width="60" height="9" rx="3" className="skel-fill" /></svg>);
}

/** A bar chart that is still loading: columns of different heights standing on a baseline. */
export function BarsSkel({ n = 17, h = 340, curve }: { n?: number; h?: number; curve?: number[] }) {
  const c = curve ?? [10, 18, 46, 62, 74, 52, 30, 8, 4, 4, 4, 12, 40, 66, 88, 100, 60];
  return (<div className="skel-bars" role="status" aria-label="Loading" style={{ height: h }}>{Array.from({ length: n }, (_, i) => <i key={i} className="skel" style={{ height: `${c[i % c.length]}%` }} />)}</div>);
}

/** Heading, an optional row of figures, and blocks of lines. */
export function PageSkel({ figures = 0, blocks = 1, rows = 6, cols = 5 }: { figures?: number; blocks?: number; rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Loading">
      <div className="page-head"><Bar w={260} h={40} /></div>
      {figures > 0 && <div className="sk-figs">{Array.from({ length: figures }, (_, i) => <div key={i}><Bar w={90} h={34} /><Bar w={110} h={10} mt={10} /></div>)}</div>}
      {Array.from({ length: blocks }, (_, i) => <div key={i} className="sk-block"><TableSkel cols={cols} rows={rows} /></div>)}
    </div>
  );
}

/** A grid of picture tiles that is still loading. */
export function TilesSkel({ n = 8 }: { n?: number }) {
  return <div className="tiles" role="status" aria-label="Loading">{Array.from({ length: n }, (_, i) => <div key={i}><Bar h={190} /><Bar w="60%" mt={12} /><Bar w="35%" h={10} mt={8} /></div>)}</div>;
}
