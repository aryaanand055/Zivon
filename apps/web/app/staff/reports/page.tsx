"use client";
import { useEffect, useState } from "react";
import { api, errText, rupees } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";
import { TableSkel } from "../../../components/skeleton";

interface Info { key: string; title: string; description: string; usesPeriod: boolean }
type Cell = string | number | null;
interface Rep { key: string; title: string; subtitle: string; columns: { key: string; label: string; type: string }[]; rows: Record<string, Cell>[]; totals: { label: string; value: number | string; type: string }[] }
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const monthStart = () => istToday().slice(0, 8) + "01";
const show = (v: Cell | undefined, t: string) => (v === null || v === undefined || v === "" ? "" : t === "money" ? rupees(Number(v)) : t === "pct" ? `${v}%` : t === "date" ? fmtDate(String(v)) : String(v));

export default function Reports() {
  const [infos, setInfos] = useState<Info[]>([]);
  const [key, setKey] = useState("revenue");
  const [from, setFrom] = useState(monthStart()); const [to, setTo] = useState(istToday());
  const [rep, setRep] = useState<Rep | null>(null);
  const [err, setErr] = useState("");
  const info = infos.find((i) => i.key === key);

  useEffect(() => {
    api<Info[]>("/reports").then(setInfos).catch((e) => setErr(errText(e)));
  }, []);
  useEffect(() => {
    setRep(null); setErr("");
    api<Rep>(`/reports/${key}?from=${from}&to=${to}`).then(setRep).catch((e) => setErr(errText(e)));
  }, [key, from, to]);

  const qs = `from=${from}&to=${to}`;
  const max = rep && rep.key === "peak-hours" ? Math.max(1, ...rep.rows.map((r) => Number(r.checkins))) : 1;

  return (<>
    <div className="page-head"><h1>Reports</h1></div>
    <div className="report-pick">
      {infos.map((i) => <button key={i.key} aria-pressed={i.key === key} onClick={() => setKey(i.key)}>{i.title}<small>{i.description}</small></button>)}
    </div>
    {err && <p className="err">{err}</p>}

    <div className="toolbar">
      {info?.usesPeriod !== false ? (<>
        <div><label htmlFor="rf">From</label><input id="rf" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label htmlFor="rt">To</label><input id="rt" type="date" value={to} min={from} max={istToday()} onChange={(e) => setTo(e.target.value)} /></div>
      </>) : <p className="mute" style={{ margin: 0 }}>This report is a snapshot of today, so it has no date range.</p>}
      <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
        <a href={`/api/reports/${key}?format=xlsx&${qs}`} download><button className="ghost" type="button">Download Excel</button></a>
        <a href={`/api/reports/${key}?format=pdf&${qs}`} download><button className="ghost" type="button">Download PDF</button></a>
      </div>
    </div>

    {!rep && !err && <TableSkel cols={5} rows={7} />}
    {rep && (<>
      <div className="tally">{rep.totals.map((t) => <div key={t.label}><b>{show(t.value, t.type)}</b><span>{t.label}</span></div>)}</div>
      <div className="card scroll-x">
        <h2>{rep.title} <span className="mute" style={{ fontSize: 15, fontWeight: 400 }}>{rep.subtitle}</span></h2>
        {rep.rows.length === 0 ? <p className="empty">No data for this period.</p> : (
          <table className="keep"><thead><tr>{rep.columns.map((c) => <th key={c.key} className={c.type === "money" || c.type === "int" ? "r" : ""}>{c.label}</th>)}</tr></thead><tbody>
            {rep.rows.map((r, i) => <tr key={i} style={r.status === "VOID" ? { color: "var(--mute)", textDecoration: "line-through" } : undefined}>
              {rep.columns.map((c) => <td key={c.key} className={c.type === "money" || c.type === "int" ? "r" : ""}>
                {rep.key === "peak-hours" && c.key === "checkins" && <span className="bar" style={{ width: Math.max(2, (Number(r.checkins) / max) * 120) }} />}
                {show(r[c.key], c.type)}</td>)}</tr>)}
          </tbody></table>)}
        {rep.rows.length >= 500 && <p className="mute">Large report: download the Excel file for the full detail.</p>}
      </div>
    </>)}

  </>);
}
