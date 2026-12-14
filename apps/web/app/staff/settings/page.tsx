"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { useUser } from "../../../lib/user-context";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
type Hours = Record<string, { open: string; close: string } | null>;
interface Holiday { id: string; date: string; name: string }

export default function Settings() {
  const isAdmin = useUser().role === "ADMIN";
  const [s, setS] = useState<Record<string, any> | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [h, setH] = useState({ date: "", name: "" });
  const [msg, setMsg] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { setS(await api("/settings")); setHolidays(await api("/holidays")); }, []);
  useEffect(() => { load(); }, [load]);
  const guard = async (fn: () => Promise<unknown>, ok = "") => { setError(""); setMsg(""); try { await fn(); setMsg(ok); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } };
  if (!s) return <p className="mute">Loading…</p>;
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });
  const hours = s.opening_hours as Hours;
  const setDay = (d: string, v: { open: string; close: string } | null) => set("opening_hours", { ...hours, [d]: v });

  const save = (e: React.FormEvent) => { e.preventDefault(); guard(async () => {
    const { studio_name, studio_phone, studio_address, opening_hours, capacity, max_session_minutes, scan_cooldown_seconds, gst_rate_default_bp, gstin, sac_code } = s;
    setS(await api("/settings", "PUT", { studio_name, studio_phone, studio_address, opening_hours, capacity: +capacity, max_session_minutes: +max_session_minutes,
      scan_cooldown_seconds: +scan_cooldown_seconds, gst_rate_default_bp: Math.round(+gst_rate_default_bp), gstin: String(gstin).toUpperCase(), sac_code }));
  }, "Saved"); };
  const text = (k: string, label: string, type = "text") => (<div><label>{label}</label>
    <input type={type} value={s[k]} disabled={!isAdmin} onChange={(e) => set(k, e.target.value)} /></div>);

  return (<>
    <form className="card" onSubmit={save}>
      <h1>Settings</h1>
      {!isAdmin && <p className="mute">Only admins can change settings.</p>}
      <div className="row">
        {text("studio_name", "Studio name")}{text("studio_phone", "Studio phone")}
        {text("studio_address", "Address")}{text("capacity", "Capacity (informational)", "number")}
        {text("max_session_minutes", "Max gym session (minutes, then auto-close)", "number")}{text("scan_cooldown_seconds", "Scan cooldown (seconds)", "number")}
        {text("gstin", "GSTIN")}{text("sac_code", "SAC code")}
        <div><label>Default GST rate (basis points, 1800 = 18%)</label>
          <input type="number" value={s.gst_rate_default_bp} disabled={!isAdmin} onChange={(e) => set("gst_rate_default_bp", e.target.value)} /></div>
      </div>
      <h2 style={{ marginTop: 20 }}>Opening hours</h2>
      {DAYS.map((d) => (<div key={d} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
        <strong style={{ width: 40 }}>{d}</strong>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" disabled={!isAdmin} checked={!!hours[d]} onChange={(e) => setDay(d, e.target.checked ? { open: "06:00", close: "22:00" } : null)} />Open</label>
        {hours[d] && <><input style={{ width: 120 }} type="time" disabled={!isAdmin} value={hours[d]!.open} onChange={(e) => setDay(d, { ...hours[d]!, open: e.target.value })} />
          to <input style={{ width: 120 }} type="time" disabled={!isAdmin} value={hours[d]!.close} onChange={(e) => setDay(d, { ...hours[d]!, close: e.target.value })} /></>}
      </div>))}
      {error && <p className="err">{error}</p>}{msg && <p className="ok">{msg}</p>}
      {isAdmin && <p><button>Save settings</button></p>}
    </form>

    <div className="card">
      <h2>Studio holidays</h2>
      <p className="mute">A holiday automatically uses one streak freeze for every member that week.</p>
      <table><tbody>{holidays.map((x) => (<tr key={x.id}><td>{x.date.slice(0, 10)}</td><td>{x.name}</td>
        <td>{isAdmin && <button className="ghost" onClick={() => guard(async () => { await api(`/holidays/${x.id}`, "DELETE"); await load(); })}>Remove</button>}</td></tr>))}</tbody></table>
      {isAdmin && <div className="row" style={{ marginTop: 12 }}>
        <input type="date" value={h.date} onChange={(e) => setH({ ...h, date: e.target.value })} />
        <input placeholder="Name, e.g. Diwali" value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} /></div>}
      {isAdmin && <p><button className="ghost" disabled={!h.date || !h.name} onClick={() => guard(async () => { await api("/holidays", "POST", h); setH({ date: "", name: "" }); await load(); })}>Add holiday</button></p>}
    </div>
  </>);
}
