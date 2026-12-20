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
  const W = 520, H = 190, P = { l: 40, r: 12, t: 14, b: 26 };
  const vs = [...pts.map((p) => p.v), ...(goal != null ? [goal] : [])];
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo || 1) * 0.15; lo -= pad; hi += pad;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  return (
    <svg className="m-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${field} over time`}>
      {ticks.map((v, i) => (<g key={i}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.12)" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(246,241,231,.6)">{v.toFixed(1)}</text></g>))}
      {goal != null && <g><line x1={P.l} x2={W - P.r} y1={y(goal)} y2={y(goal)} stroke="#8fc79b" strokeDasharray="5 4" /><text x={W - P.r} y={y(goal) - 5} textAnchor="end" fontSize="11" fill="#8fc79b">Goal {goal} {unit}</text></g>}
      <polyline fill="none" stroke="#e8cd83" strokeWidth="2.5" strokeLinejoin="round" points={pts.map((p) => `${x(p.t)},${y(p.v)}`).join(" ")} />
      {pts.map((p, i) => <circle key={i} cx={x(p.t)} cy={y(p.v)} r="3.5" fill="#e8cd83"><title>{`${fmtDate(new Date(p.t).toISOString().slice(0, 10))}: ${p.v} ${unit}`}</title></circle>)}
      <text x={P.l} y={H - 6} fontSize="11" fill="rgba(246,241,231,.6)">{fmtDate(new Date(t0).toISOString().slice(0, 10))}</text>
      <text x={W - P.r} y={H - 6} textAnchor="end" fontSize="11" fill="rgba(246,241,231,.6)">{fmtDate(new Date(t1).toISOString().slice(0, 10))}</text>
    </svg>);
}

export default function Body() {
  const [d, setD] = useState<Data | null>(null);
  const [field, setField] = useState<Key>("weightKg");
  const [form, setForm] = useState<Record<string, string>>({});
  const [date, setDate] = useState("");
  const [goal, setGoal] = useState("");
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
  const saveGoal = async () => { setErr(""); try { if (goal.trim() === "") await api(`/me/goals/body/${field}`, "DELETE"); else await api("/me/goals/body", "PUT", { field, target: Number(goal) }); setGoal(""); load(); } catch (e) { setErr(errText(e)); } };
  const remove = async (id: string) => { try { await api(`/me/measurements/${id}`, "DELETE"); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Body</h1></div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    <div className="m-split">
      <div className="card">
        <h2>Progress</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }} role="tablist" aria-label="Measurement">
          {FIELDS.map((x) => <button key={x.key} role="tab" aria-selected={field === x.key} className={field === x.key ? "small" : "ghost small"} onClick={() => { setField(x.key); setGoal(""); }}>{x.label}</button>)}
        </div>
        <Chart rows={withField} field={field} goal={d?.goals[field]} unit={f.unit} />
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <input type="number" step="0.1" placeholder={d?.goals[field] != null ? `Goal: ${d.goals[field]} ${f.unit} (empty removes)` : `${f.label} goal in ${f.unit}`} value={goal} onChange={(e) => setGoal(e.target.value)} aria-label={`${f.label} goal`} />
          <button onClick={saveGoal} disabled={!goal && d?.goals[field] == null}>Save goal</button>
        </div>
        {rows.length >= 2 && (<>
          <h3 style={{ marginTop: 22 }}>Compare two dates</h3>
          <div className="row">
            <div><label htmlFor="ca">From</label><Select id="ca" value={a} onChange={(e) => setA(e.target.value)}><option value="">Choose</option>{rows.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.measuredOn)}</option>)}</Select></div>
            <div><label htmlFor="cb">To</label><Select id="cb" value={b} onChange={(e) => setB(e.target.value)}><option value="">Choose</option>{rows.map((r) => <option key={r.id} value={r.id}>{fmtDate(r.measuredOn)}</option>)}</Select></div>
          </div>
          {ra && rb && (<table style={{ marginTop: 12 }}><thead><tr><th>Measure</th><th>{fmtDate(ra.measuredOn)}</th><th>{fmtDate(rb.measuredOn)}</th><th>Change</th></tr></thead><tbody>
            {FIELDS.filter((x) => ra[x.key] != null && rb[x.key] != null).map((x) => { const c = rb[x.key] - ra[x.key]; return (
              <tr key={x.key}><td>{x.label}</td><td className="num">{ra[x.key]} {x.unit}</td><td className="num">{rb[x.key]} {x.unit}</td><td className="num">{c > 0 ? "+" : ""}{c.toFixed(1)} {x.unit}</td></tr>); })}
          </tbody></table>)}
        </>)}
      </div>
      <div>
        <div className="card">
          <h2>Add measurements</h2>
          <p className="mute">Fill in only what you measured today.</p>
          <label htmlFor="md">Date</label><input id="md" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          <div className="row">{FIELDS.map((x) => (<div key={x.key}><label htmlFor={"f-" + x.key}>{x.label} ({x.unit})</label>
            <input id={"f-" + x.key} type="number" step="0.1" min="0" inputMode="decimal" value={form[x.key] ?? ""} onChange={(e) => setForm({ ...form, [x.key]: e.target.value })} /></div>))}</div>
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
