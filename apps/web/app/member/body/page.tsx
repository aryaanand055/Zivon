"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Select } from "../../../components/inputs";
import { api, errText } from "../../../lib/api";
import { useUser } from "../../../lib/user-context";
import { fmtDate } from "../../../lib/member";

const FIELDS = [
  { key: "weightKg", label: "Weight", unit: "kg" }, { key: "bodyFatPct", label: "Body fat", unit: "%" }, { key: "muscleMassKg", label: "Muscle mass", unit: "kg" },
  { key: "heightCm", label: "Height", unit: "cm" }, { key: "chestCm", label: "Chest", unit: "cm" }, { key: "waistCm", label: "Waist", unit: "cm" },
  { key: "hipCm", label: "Hips", unit: "cm" }, { key: "armCm", label: "Arm", unit: "cm" }, { key: "thighCm", label: "Thigh", unit: "cm" },
] as const;
type Key = (typeof FIELDS)[number]["key"];
interface Row { id: string; measuredOn: string; enteredBy: string; weightKg: number | null; [k: string]: any }
interface Data { items: Row[]; goals: Record<string, number> }

function Chart({ rows, field, goal, unit }: { rows: Row[]; field: Key; goal?: number; unit: string }) {
  const pts = rows.filter((r) => r[field] != null).map((r) => ({ t: new Date(r.measuredOn).getTime(), v: r[field] as number }));
  if (pts.length < 2) return <p className="empty">Add at least two entries to see a chart.</p>;
  const W = 360, H = 220, P = { l: 38, r: 14, t: 16, b: 28 };
  const vs = [...pts.map((p) => p.v), ...(goal != null ? [goal] : [])];
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo || 1) * 0.18; lo -= pad; hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const line = pts.map((p) => `${x(p.t)},${y(p.v)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="m-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${field} over time`}>
      <defs><linearGradient id="bgrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8cd83" stopOpacity=".32" /><stop offset="1" stopColor="#e8cd83" stopOpacity="0" /></linearGradient></defs>
      {ticks.map((v, i) => (<g key={i}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.1)" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(246,241,231,.6)">{v.toFixed(1)}</text></g>))}
      {goal != null && <g><line x1={P.l} x2={W - P.r} y1={y(goal)} y2={y(goal)} stroke="#8fc79b" strokeDasharray="5 4" /><text x={W - P.r} y={y(goal) - 5} textAnchor="end" fontSize="11" fill="#8fc79b">Target {goal} {unit}</text></g>}
      <polygon fill="url(#bgrad)" points={`${x(pts[0].t)},${H - P.b} ${line} ${x(last.t)},${H - P.b}`} />
      <polyline fill="none" stroke="#e8cd83" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={line} />
      {pts.map((p, i) => <circle key={i} cx={x(p.t)} cy={y(p.v)} r={i === pts.length - 1 ? 5 : 3} fill="#e8cd83"><title>{`${fmtDate(new Date(p.t).toISOString().slice(0, 10))}: ${p.v} ${unit}`}</title></circle>)}
      <text x={P.l} y={H - 8} fontSize="11" fill="rgba(246,241,231,.6)">{fmtDate(new Date(t0).toISOString().slice(0, 10))}</text>
      <text x={W - P.r} y={H - 8} textAnchor="end" fontSize="11" fill="rgba(246,241,231,.6)">{fmtDate(new Date(t1).toISOString().slice(0, 10))}</text>
    </svg>);
}

export default function Body() {
  const [d, setD] = useState<Data | null>(null);
  const [field, setField] = useState<Key>("weightKg");
  const [form, setForm] = useState<Record<string, string>>({});
  const [date, setDate] = useState("");
  const [editGoals, setEditGoals] = useState(false);
  const [gForm, setGForm] = useState<Record<string, string>>({});
  const [a, setA] = useState(""); const [b, setB] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api<Data>("/me/measurements").then(setD).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const f = FIELDS.find((x) => x.key === field)!;
  const rows = d?.items ?? [];
  const withField = useMemo(() => rows.filter((r) => r[field] != null), [rows, field]);
  const mine = useUser();
  const ra = rows.find((r) => r.id === a), rb = rows.find((r) => r.id === b);
  const submit = async () => {
    setErr(""); setMsg("");
    const body: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(form)) if (v.trim() !== "") body[k] = Number(v);
    if (date) body.measuredOn = date;
    try { await api("/me/measurements", "POST", body); setForm({}); setDate(""); setMsg("Measurements saved"); load(); } catch (e) { setErr(errText(e)); }
  };
  const openGoals = () => { const g: Record<string, string> = {}; for (const x of FIELDS) g[x.key] = d?.goals[x.key] != null ? String(d.goals[x.key]) : ""; setGForm(g); setEditGoals(true); };
  const saveGoals = async () => {
    setErr(""); setMsg("");
    try {
      for (const x of FIELDS) {
        const had = d?.goals[x.key], now = (gForm[x.key] ?? "").trim();
        if (now === "" && had != null) await api(`/me/goals/body/${x.key}`, "DELETE");
        else if (now !== "" && Number(now) !== had) await api("/me/goals/body", "PUT", { field: x.key, target: Number(now) });
      }
      setEditGoals(false); setMsg("Targets saved"); load();
    } catch (e) { setErr(errText(e)); }
  };
  const preset = (kind: "prev" | "first") => { if (rows.length < 2) return; const last = rows[rows.length - 1]; setB(last.id); setA(kind === "prev" ? rows[rows.length - 2].id : rows[0].id); };
  const remove = async (id: string) => { try { await api(`/me/measurements/${id}`, "DELETE"); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Body</h1></div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    <div className="m-split">
      <div>
      <div className="card">
        <div className="bf-head"><h2>Progress</h2>
          <button className={editGoals ? "ghost small" : "small"} onClick={() => (editGoals ? setEditGoals(false) : openGoals())}>{editGoals ? "Close" : "Set targets"}</button></div>
        {editGoals && (<div className="bf-goals">
          <p className="mute">Set a target for any measurement. Leave a box empty for no target.</p>
          <div className="bf-grid">{FIELDS.map((x) => { const cur = [...rows].reverse().find((r) => r[x.key] != null)?.[x.key]; return (<div key={x.key}>
            <label htmlFor={"g-" + x.key}>{x.label} ({x.unit}){cur != null ? <span className="bf-cur"> · now {cur}</span> : null}</label>
            <input id={"g-" + x.key} className="bf" type="number" step="0.1" min="0" inputMode="decimal" value={gForm[x.key] ?? ""} onChange={(e) => setGForm({ ...gForm, [x.key]: e.target.value })} /></div>); })}</div>
          <div style={{ marginTop: 16, display: "flex", gap: 10 }}><button onClick={saveGoals}>Save targets</button><button className="ghost" onClick={() => setEditGoals(false)}>Cancel</button></div>
        </div>)}
        <div className="bf-pick"><Select id="metric" aria-label="Measurement shown" value={field} onChange={(e) => setField(e.target.value as Key)}>{FIELDS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></div>
        {withField.length > 0 && (() => {
          const first = withField[0][field] as number, now = withField[withField.length - 1][field] as number, g = d?.goals[field], ch = now - first;
          return (<div className="bf-stats">
            <div><b>{now}</b><span>now ({f.unit})</span></div>
            <div><b className={withField.length > 1 ? "" : "mute"}>{withField.length > 1 ? `${ch > 0 ? "+" : ""}${ch.toFixed(1)}` : "–"}</b><span>since first</span></div>
            <div><b>{g != null ? g : "–"}</b><span>{g != null ? `target · ${Math.abs(g - now).toFixed(1)} to go` : "no target"}</span></div>
          </div>);
        })()}
        <Chart rows={withField} field={field} goal={d?.goals[field]} unit={f.unit} />
      </div>
      {rows.length >= 2 && (<div className="card">
        <h2>Compare reports</h2>
        <div className="bf-presets"><button className="ghost small" onClick={() => preset("prev")}>Latest vs previous</button><button className="ghost small" onClick={() => preset("first")}>Latest vs first</button></div>
        <div className="bf-grid">
          <div><label htmlFor="ca">From</label><Select id="ca" value={a} onChange={(e) => setA(e.target.value)}><option value="">Choose</option>{rows.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.measuredOn)}</option>)}</Select></div>
          <div><label htmlFor="cb">To</label><Select id="cb" value={b} onChange={(e) => setB(e.target.value)}><option value="">Choose</option>{rows.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.measuredOn)}</option>)}</Select></div>
        </div>
        {ra && rb && (<div className="bf-cmp">
          <div className="bf-cmp-h"><span /><span>{fmtDate(ra.measuredOn)}</span><span>{fmtDate(rb.measuredOn)}</span><span>Change</span></div>
          {FIELDS.filter((x) => ra[x.key] != null && rb[x.key] != null).map((x) => { const c = rb[x.key] - ra[x.key]; const g = d?.goals[x.key];
            const good = g != null && c !== 0 ? Math.abs(g - rb[x.key]) < Math.abs(g - ra[x.key]) : null;
            return (<div key={x.key} className="bf-cmp-r"><span>{x.label}</span><span>{ra[x.key]}</span><span>{rb[x.key]}</span>
              <span className={good == null ? "" : good ? "up" : "down"}>{c > 0 ? "+" : ""}{c.toFixed(1)} {x.unit}</span></div>); })}
          {FIELDS.every((x) => ra[x.key] == null || rb[x.key] == null) && <p className="empty">These two reports have no measurement in common.</p>}
        </div>)}
      </div>)}
      </div>
      <div>
        <div className="card">
          <h2>Add measurements</h2>
          <p className="mute">Fill in only what you measured today.</p>
          <label htmlFor="md">Date</label><input id="md" className="bf" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          <div className="bf-grid">{FIELDS.map((x) => (<div key={x.key}><label htmlFor={"f-" + x.key}>{x.label} ({x.unit})</label>
            <input id={"f-" + x.key} className="bf" type="number" step="0.1" min="0" inputMode="decimal" value={form[x.key] ?? ""} onChange={(e) => setForm({ ...form, [x.key]: e.target.value })} /></div>))}</div>
          <div style={{ marginTop: 16 }}><button onClick={submit} disabled={Object.values(form).every((v) => !v?.trim())}>Save measurements</button></div>
        </div>
        <div className="card">
          <h2>History</h2>
          {rows.length === 0 ? <p className="empty">Nothing recorded yet. Your trainer can add measurements for you too.</p> : (
            <ul className="m-list">{[...rows].reverse().map((r) => (
              <li key={r.id}><div className="t">{fmtDate(r.measuredOn)}</div>
                <div>{FIELDS.filter((x) => r[x.key] != null).map((x) => `${x.label} ${r[x.key]} ${x.unit}`).join(" · ")}</div>
                <div className="mute">{r.enteredBy === mine.id ? <>Added by you · <button className="ghost small" onClick={() => remove(r.id)}>Delete</button></> : "Added by your trainer"}</div></li>))}</ul>)}
        </div>
      </div>
    </div>
  </>);
}
