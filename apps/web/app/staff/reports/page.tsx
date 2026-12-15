"use client";
import { useEffect, useState } from "react";
import { api, errText, rupees } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";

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
  const [sched, setSched] = useState<{ weekly: boolean; monthly: boolean; keys: string[] } | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const info = infos.find((i) => i.key === key);

  useEffect(() => {
    api<Info[]>("/reports").then(setInfos).catch((e) => setErr(errText(e)));
    api("/settings").then((s) => setSched({ weekly: !!s.report_weekly_email, monthly: !!s.report_monthly_email, keys: s.report_scheduled_keys }));
  }, []);
  useEffect(() => {
    setRep(null); setErr("");
    api<Rep>(`/reports/${key}?from=${from}&to=${to}`).then(setRep).catch((e) => setErr(errText(e)));
  }, [key, from, to]);

  const qs = `from=${from}&to=${to}`;
  const saveSched = async (next: NonNullable<typeof sched>) => {
    setSched(next); setErr(""); setMsg("");
    try { await api("/settings", "PUT", { report_weekly_email: next.weekly, report_monthly_email: next.monthly, report_scheduled_keys: next.keys }); setMsg("Schedule saved."); } catch (e) { setErr(errText(e)); }
  };
  const sendNow = async (c: "weekly" | "monthly") => {
    setErr(""); setMsg("");
    try { const r = await api(`/reports/send-now/${c}`, "POST"); setMsg(r.queued ? `Queued for ${r.queued} admin${r.queued > 1 ? "s" : ""} (${r.period.from} to ${r.period.to}).` : "No admin has an email address, so nothing was queued."); } catch (e) { setErr(errText(e)); }
  };
  const max = rep && rep.key === "peak-hours" ? Math.max(1, ...rep.rows.map((r) => Number(r.checkins))) : 1;

  return (<>
    <div className="page-head"><h1>Reports</h1></div>
    <div className="report-pick">
      {infos.map((i) => <button key={i.key} aria-pressed={i.key === key} onClick={() => setKey(i.key)}>{i.title}<small>{i.description}</small></button>)}
    </div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}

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

    {rep && (<>
      <div className="tally">{rep.totals.map((t) => <div key={t.label}><b>{show(t.value, t.type)}</b><span>{t.label}</span></div>)}</div>
      <div className="card scroll-x">
        <h2>{rep.title} <span className="mute" style={{ fontSize: 15, fontWeight: 400 }}>{rep.subtitle}</span></h2>
        {rep.rows.length === 0 ? <p className="empty">No data for this period.</p> : (
          <table><thead><tr>{rep.columns.map((c) => <th key={c.key} className={c.type === "money" || c.type === "int" ? "r" : ""}>{c.label}</th>)}</tr></thead><tbody>
            {rep.rows.map((r, i) => <tr key={i} style={r.status === "VOID" ? { color: "var(--mute)", textDecoration: "line-through" } : undefined}>
              {rep.columns.map((c) => <td key={c.key} className={c.type === "money" || c.type === "int" ? "r" : ""}>
                {rep.key === "peak-hours" && c.key === "checkins" && <span className="bar" style={{ width: Math.max(2, (Number(r.checkins) / max) * 120) }} />}
                {show(r[c.key], c.type)}</td>)}</tr>)}
          </tbody></table>)}
        {rep.rows.length >= 500 && <p className="mute">Large report: download the Excel file for the full detail.</p>}
      </div>
    </>)}

    {sched && (
      <section className="card edge-court">
        <h2>Email reports to admins</h2>
        <p className="mute">Sent after 7 AM: weekly on Monday (the week just ended, Monday to Sunday) and monthly on the 1st (the month just ended). Each email has an Excel and a PDF file. Only active admins get them.</p>
        <label className="check"><input type="checkbox" checked={sched.weekly} onChange={(e) => saveSched({ ...sched, weekly: e.target.checked })} /> Weekly report</label>
        <label className="check"><input type="checkbox" checked={sched.monthly} onChange={(e) => saveSched({ ...sched, monthly: e.target.checked })} /> Monthly report</label>
        <h3 style={{ marginTop: 14 }}>Reports in the email</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 18px" }}>
          {infos.map((i) => <label key={i.key} className="check"><input type="checkbox" checked={sched.keys.includes(i.key)}
            onChange={(e) => saveSched({ ...sched, keys: e.target.checked ? [...sched.keys, i.key] : sched.keys.filter((k) => k !== i.key) })} /> {i.title}</label>)}
        </div>
        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <button className="ghost small" onClick={() => sendNow("weekly")}>Send last week's now</button>
          <button className="ghost small" onClick={() => sendNow("monthly")}>Send last month's now</button>
        </div>
        <p className="mute">Emails wait in the outbox until the email provider is set up.</p>
      </section>)}
  </>);
}
