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
  const [devices, setDevices] = useState<{ id: string; serialNumber: string; name: string; active: boolean; lastSeenAt: string | null }[]>([]);
  const [screenToken, setScreenToken] = useState("");
  const [dev, setDev] = useState({ serialNumber: "", name: "Entrance" });
  const load = useCallback(async () => { setS(await api("/settings")); setHolidays(await api("/holidays")); if (isAdmin) { setDevices(await api("/devices")); setScreenToken((await api("/display/link")).token); } }, [isAdmin]);
  useEffect(() => { load(); }, [load]);
  const guard = async (fn: () => Promise<unknown>, ok = "") => { setError(""); setMsg(""); try { await fn(); setMsg(ok); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } };
  if (!s) return <p className="mute">Loading…</p>;
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });
  const hours = s.opening_hours as Hours;
  const setDay = (d: string, v: { open: string; close: string } | null) => set("opening_hours", { ...hours, [d]: v });

  const save = (e: React.FormEvent) => { e.preventDefault(); guard(async () => {
    const { studio_name, studio_phone, studio_address, opening_hours, capacity, max_session_minutes, scan_cooldown_seconds, device_utc_offset_minutes, gst_rate_default_bp, gstin, sac_code, merch_hsn } = s;
    setS(await api("/settings", "PUT", { studio_name, studio_phone, studio_address, opening_hours, capacity: +capacity, max_session_minutes: +max_session_minutes,
      scan_cooldown_seconds: +scan_cooldown_seconds, device_utc_offset_minutes: +device_utc_offset_minutes, gst_rate_default_bp: Math.round(+gst_rate_default_bp), gstin: String(gstin).toUpperCase(), sac_code, merch_hsn }));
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
        {text("max_session_minutes", "Longest gym visit in minutes (then checked out automatically)", "number")}{text("scan_cooldown_seconds", "Ignore repeat scans within (seconds)", "number")}
        {text("device_utc_offset_minutes", "Device clock offset from UTC in minutes (330 for India)", "number")}
        {text("gstin", "GSTIN")}{text("sac_code", "SAC code (memberships)")}{text("merch_hsn", "HSN code (merchandise invoices)")}
        <div><label>Default GST rate (basis points, 1800 = 18%)</label>
          <input type="number" value={s.gst_rate_default_bp} disabled={!isAdmin} onChange={(e) => set("gst_rate_default_bp", e.target.value)} /></div>
      </div>
      <h2 style={{ marginTop: 20 }}>Opening hours</h2>
      {DAYS.map((d) => (<div key={d} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 6 }}>
        <strong style={{ width: 40 }}>{d}</strong>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" disabled={!isAdmin} checked={!!hours[d]} onChange={(e) => setDay(d, e.target.checked ? { open: "06:00", close: "22:00" } : null)} />Open</label>
        {hours[d] && <><input style={{ width: 116, minWidth: 0 }} type="time" disabled={!isAdmin} value={hours[d]!.open} onChange={(e) => setDay(d, { ...hours[d]!, open: e.target.value })} />
          to <input style={{ width: 116, minWidth: 0 }} type="time" disabled={!isAdmin} value={hours[d]!.close} onChange={(e) => setDay(d, { ...hours[d]!, close: e.target.value })} /></>}
      </div>))}
      {error && <p className="err">{error}</p>}{msg && <p className="ok">{msg}</p>}
      {isAdmin && <p><button>Save settings</button></p>}
    </form>

    {isAdmin && screenToken && (<div className="card">
      <h2>Entrance screen</h2>
      <p className="mute">Open this link in full screen on the PC next to the entrance device. Anyone with the link can see the screen, so share it only with that PC. If it leaks, make a new one: the old link stops working at once.</p>
      <input readOnly value={`${typeof window === "undefined" ? "" : window.location.origin}/display/${screenToken}`} onFocus={(e) => e.currentTarget.select()} aria-label="Entrance screen link" />
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <a href={`/display/${screenToken}`} target="_blank" rel="noreferrer"><button type="button" className="ghost">Open screen</button></a>
        <button type="button" className="ghost" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/display/${screenToken}`).then(() => { setError(""); setMsg("Link copied"); })}>Copy link</button>
        <button type="button" className="ghost" onClick={() => { if (confirm("Make a new link? The screen using the old link will stop working until you open the new one.")) guard(async () => setScreenToken((await api("/display/link/regenerate", "POST")).token), "New link made. Open it on the entrance PC."); }}>Make a new link</button></p>
    </div>)}

    {isAdmin && (<div className="card">
      <h2>Entrance device</h2>
      <p className="mute">Only devices listed here can send scans. In the device's cloud-server settings, set the server address to this computer and port 4000, then add its serial number below.</p>
      <table><tbody>{devices.map((d) => (<tr key={d.id}><td>{d.name}<div className="mute">{d.serialNumber}</div></td>
        <td>{d.lastSeenAt ? `Last seen ${new Date(d.lastSeenAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : "Not seen yet"}</td>
        <td><span className={"pill" + (d.active ? "" : " off")}>{d.active ? "accepting scans" : "blocked"}</span></td>
        <td><button className="ghost small" onClick={() => guard(async () => { await api(`/devices/${d.id}`, "PATCH", { active: !d.active }); await load(); })}>{d.active ? "Block" : "Allow"}</button></td></tr>))}</tbody></table>
      {devices.length === 0 && <p className="empty">No device added yet.</p>}
      <div className="row"><div><label>Serial number</label><input value={dev.serialNumber} onChange={(e) => setDev({ ...dev, serialNumber: e.target.value })} /></div>
        <div><label>Name</label><input value={dev.name} onChange={(e) => setDev({ ...dev, name: e.target.value })} /></div></div>
      <p><button className="ghost" disabled={dev.serialNumber.length < 3} onClick={() => guard(async () => { await api("/devices", "POST", dev); setDev({ serialNumber: "", name: "Entrance" }); await load(); })}>Add device</button></p>
    </div>)}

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
