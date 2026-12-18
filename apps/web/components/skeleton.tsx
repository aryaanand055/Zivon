// Loading placeholders. Pages show these until their data arrives, then swap in the real content.
export const Bar = ({ w = "100%", h = 14, mt = 0 }: { w?: number | string; h?: number; mt?: number }) =>
  <span className="skel" aria-hidden="true" style={{ display: "block", width: w, height: h, marginTop: mt }} />;

const WIDTHS = ["62%", "40%", "74%", "52%", "34%", "58%"];

/** A table that is still loading. With `head`, the column titles are real and only the cells are placeholders. */
export function TableSkel({ cols = 5, rows = 8, head }: { cols?: number; rows?: number; head?: string[] }) {
  const n = head ? head.length : cols;
  if (head) return (
    <table role="status" aria-label="Loading"><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{Array.from({ length: rows }, (_, r) => <tr key={r}>{head.map((_, c) => <td key={c}><Bar w={WIDTHS[(r + c * 2) % WIDTHS.length]} h={c === 0 ? 14 : 12} /></td>)}</tr>)}</tbody></table>);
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
