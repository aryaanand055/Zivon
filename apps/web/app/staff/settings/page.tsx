"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { Bar } from "../../../components/skeleton";
import { useUser } from "../../../lib/user-context";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
type Hours = Record<string, { open: string; close: string; breakFrom?: string; breakTo?: string } | null>;
interface RInfo { key: string; title: string }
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
  const [infos, setInfos] = useState<RInfo[]>([]);
  const [rmsg, setRmsg] = useState("");
  const load = useCallback(async () => { setS(await api("/settings")); setHolidays(await api("/holidays")); if (isAdmin) { setDevices(await api("/devices")); setScreenToken((await api("/display/link")).token); setInfos(await api("/reports")); } }, [isAdmin]);
  useEffect(() => { load(); }, [load]);
  const guard = async (fn: () => Promise<unknown>, ok = "") => { setError(""); setMsg(""); try { await fn(); setMsg(ok); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } };
  if (!s) return (<div role="status" aria-label="Loading"><h1>Studio settings</h1><div className="row">{["Studio name", "Studio phone", "Address", "Capacity (informational)", "GSTIN", "Default GST rate"].map((l) => <div key={l}><label>{l}</label><div style={{ padding: "10px 0" }}><Bar w="60%" h={16} /></div></div>)}</div>
    <h2 style={{ marginTop: 28 }}>Opening hours</h2><Bar w="40%" h={16} /></div>);
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });
  const hours = s.opening_hours as Hours;
  const setDay = (d: string, v: Hours[string]) => set("opening_hours", { ...hours, [d]: v });

  const saveReports = async (patch: Record<string, unknown>) => {
    setRmsg("");
    try { setS(await api("/settings", "PUT", patch)); setRmsg("Saved."); } catch (e) { setError(errText(e)); }
  };
  const sendNow = async (c: "weekly" | "monthly") => {
    setRmsg("");
    try { const r = await api(`/reports/send-now/${c}`, "POST"); setRmsg(r.queued ? `Queued for ${r.queued} admin${r.queued > 1 ? "s" : ""} (${r.period.from} to ${r.period.to}).` : "No admin has an email address, so nothing was queued."); } catch (e) { setError(errText(e)); }
  };
  const save = (e: React.FormEvent) => { e.preventDefault(); guard(async () => {
    const { studio_name, studio_phone, studio_address, opening_hours, capacity, max_session_minutes, scan_cooldown_seconds, device_utc_offset_minutes, gst_rate_default_bp, gstin, sac_code, merch_hsn } = s;
    setS(await api("/settings", "PUT", { studio_name, studio_phone, studio_address, opening_hours, capacity: +capacity, max_session_minutes: +max_session_minutes,
      scan_cooldown_seconds: +scan_cooldown_seconds, device_utc_offset_minutes: +device_utc_offset_minutes, gst_rate_default_bp: Math.round(+gst_rate_default_bp), gstin: String(gstin).toUpperCase(), sac_code, merch_hsn }));
  }, "Saved"); };
  const num = (k: string, label: string) => (<input type="number" aria-label={label} value={s[k]} disabled={!isAdmin} onChange={(e) => set(k, e.target.value)} />);
  const text = (k: string, label: string, type = "text") => (<div><label>{label}</label>
    <input type={type} value={s[k]} disabled={!isAdmin} onChange={(e) => set(k, e.target.value)} /></div>);

  return (<>
    <form className="card" onSubmit={save}>
      <h1>Studio settings</h1>
      {!isAdmin && <p className="mute">Only admins can change settings.</p>}
      <div className="row">
        {text("studio_name", "Studio name")}{text("studio_phone", "Studio phone")}
        {text("studio_address", "Address")}{text("gstin", "GSTIN")}
        {text("sac_code", "SAC code (memberships)")}{text("merch_hsn", "HSN code (merchandise invoices)")}
      </div>
      <h2 style={{ marginTop: 28 }}>Rules</h2>
      <p className="sent">The studio fits about {num("capacity", "Capacity")} people, which is for information only.<br />
        A visit longer than {num("max_session_minutes", "Longest gym visit in minutes")} minutes is checked out automatically.<br />
        A second scan within {num("scan_cooldown_seconds", "Ignore repeat scans within (seconds)")} seconds is ignored.<br />
        The entrance device clock runs {num("device_utc_offset_minutes", "Device clock offset from UTC in minutes")} minutes ahead of UTC (330 for India).<br />
        New packages charge {num("gst_rate_default_bp", "Default GST rate in basis points")} basis points of GST unless set otherwise (1800 = 18%).</p>
      <h2 style={{ marginTop: 20 }}>Opening hours</h2>
      <p className="mute">Closed between the two sessions on days where a break is set. Scans in the break are flagged for review.</p>
      {DAYS.map((d) => (<div key={d} className="hours-row">
        <strong style={{ textTransform: "capitalize" }}>{d}</strong>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" disabled={!isAdmin} checked={!!hours[d]} onChange={(e) => setDay(d, e.target.checked ? { open: "05:30", close: "21:00", breakFrom: "12:00", breakTo: "16:00" } : null)} />Open</label>
        {hours[d] && <div className="times">
          <input type="time" aria-label={`${d} opens`} disabled={!isAdmin} value={hours[d]!.open} onChange={(e) => setDay(d, { ...hours[d]!, open: e.target.value })} />
          <span>to</span>
          <input type="time" aria-label={`${d} closes`} disabled={!isAdmin} value={hours[d]!.close} onChange={(e) => setDay(d, { ...hours[d]!, close: e.target.value })} />
          <span style={{ marginLeft: 14 }}>closed</span>
          <input type="time" aria-label={`${d} break starts`} disabled={!isAdmin} value={hours[d]!.breakFrom ?? ""} onChange={(e) => setDay(d, { ...hours[d]!, breakFrom: e.target.value || undefined, breakTo: e.target.value ? hours[d]!.breakTo ?? "16:00" : undefined })} />
          <span>to</span>
          <input type="time" aria-label={`${d} break ends`} disabled={!isAdmin} value={hours[d]!.breakTo ?? ""} onChange={(e) => setDay(d, { ...hours[d]!, breakTo: e.target.value || undefined, breakFrom: e.target.value ? hours[d]!.breakFrom ?? "12:00" : undefined })} />
        </div>}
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
        <a href={`/display/${screenToken}?test=1`} target="_blank" rel="noreferrer"><button type="button" className="ghost">Test celebrations</button></a>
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

    {isAdmin && (<div className="card">
      <h2>Email reports to admins</h2>
      <p className="mute">Sent after 7 AM: weekly on Monday for the week just ended, monthly on the 1st for the month just ended. Each email carries an Excel and a PDF file. Only active admins receive them.</p>
      <label className="check"><input type="checkbox" checked={!!s.report_weekly_email} onChange={(e) => saveReports({ report_weekly_email: e.target.checked })} />Weekly report</label>
      <label className="check"><input type="checkbox" checked={!!s.report_monthly_email} onChange={(e) => saveReports({ report_monthly_email: e.target.checked })} />Monthly report</label>
      <label style={{ marginTop: 22 }}>Reports in the email</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 22px" }}>
        {infos.map((i) => <label key={i.key} className="check" style={{ textTransform: "none", letterSpacing: 0, fontSize: 14.5, color: "var(--fg)", fontWeight: 500 }}><input type="checkbox" checked={(s.report_scheduled_keys as string[]).includes(i.key)}
          onChange={(e) => saveReports({ report_scheduled_keys: e.target.checked ? [...s.report_scheduled_keys, i.key] : (s.report_scheduled_keys as string[]).filter((k) => k !== i.key) })} />{i.title}</label>)}
      </div>
      <p style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
        <button type="button" className="ghost small" onClick={() => sendNow("weekly")}>Send last week's now</button>
        <button type="button" className="ghost small" onClick={() => sendNow("monthly")}>Send last month's now</button></p>
      {rmsg && <p className="ok">{rmsg}</p>}
      <p className="mute">Emails wait in the outbox until the email provider is set up.</p>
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
