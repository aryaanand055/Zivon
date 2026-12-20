"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText, timeOf } from "../../../lib/api";
import { useUser } from "../../../lib/user-context";
import { Pick } from "../../../components/inputs";

interface Res { id: string; name: string | null; deviceUserId: string; result: string; flags: string[]; at: string }
interface Row { id: string; name: string | null; deviceUserId: string; at: string; verifyType: string; result: string | null }
const RESULT: Record<string, { text: string; good?: boolean }> = {
  checked_in: { text: "Checked in", good: true }, checked_out: { text: "Checked out", good: true },
  autoclosed_checked_in: { text: "Checked in. The earlier forgotten visit was closed automatically", good: true },
  ignored_cooldown: { text: "Ignored: scanned again too soon after the last scan" },
  ignored_out_of_order: { text: "Ignored: an earlier time than the last scan" },
  unknown_user: { text: "Unknown ID: no member or staff has this device ID" },
  simulated_cleared: { text: "Removed" },
};
const FLAG: Record<string, string> = { off_hours: "outside opening hours", holiday: "studio holiday", suspended: "account suspended", archived: "account archived", no_membership: "no active membership" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const nowLocal = () => { const d = new Date(Date.now() + 330 * 60_000); return d.toISOString().slice(0, 16); };

export default function Simulator() {
  const isAdmin = useUser().role === "ADMIN";
  const [uid, setUid] = useState("");
  const [verify, setVerify] = useState("finger");
  const [custom, setCustom] = useState(false);
  const [at, setAt] = useState(nowLocal());
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(() => api<Row[]>("/attendance/simulate").then(setRows).catch(() => setRows([])), []);
  useEffect(() => { load(); }, [load]);
  if (!isAdmin) return <div className="card"><h1>Scan simulator</h1><p className="mute">Only admins can use this.</p></div>;

  const ready = uid.trim().length > 0;
  async function scan() {
    setErr(""); setBusy(true); setRes(null);
    try {
      const body = { deviceUserId: uid.trim(), verifyType: verify, at: custom ? new Date(`${at}:00+05:30`).toISOString() : undefined };
      setRes(await api<Res>("/attendance/simulate", "POST", body)); load();
    } catch (e) { setErr(errText(e)); }
    setBusy(false);
  }
  async function clear() {
    if (!confirm("Remove every visit created by fake scans? Rewards from them are reversed.")) return;
    try { const r = await api<{ cleared: number }>("/attendance/simulate/clear", "POST"); setErr(""); setRes(null); load(); alert(`${r.cleared} fake visit${r.cleared === 1 ? "" : "s"} removed`); } catch (e) { setErr(errText(e)); }
  }
  const out = res ? RESULT[res.result] : null;

  return (<>
    <div className="page-head"><h1>Scan simulator</h1></div>
    <p className="mute" style={{ maxWidth: 620 }}>A temporary tool that acts like the entrance device. Like the real scanner, you only give it a device ID. The system finds the person, checks them in or out, raises the same flags and updates rewards and the entrance screen. Scan the same ID again later to test checkout.</p>

    <section className="card" style={{ maxWidth: 720, marginTop: 18 }}>
      <h2 style={{ marginTop: 0 }}>Fake a scan</h2>
      <div><label htmlFor="sim-uid">Device ID</label><input id="sim-uid" value={uid} maxLength={20} inputMode="numeric" autoFocus onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => { if (e.key === "Enter" && ready && !busy) scan(); }} placeholder="The number the device sends" style={{ maxWidth: 220 }} /></div>

      <div className="sim-row">
        <div><label>Scanned with</label><Pick value={verify} onChange={(e) => setVerify(e.target.value)}><option value="finger">Fingerprint</option><option value="face">Face</option></Pick></div>
        <div><label>Time</label><Pick value={custom ? "custom" : "now"} onChange={(e) => setCustom(e.target.value === "custom")}><option value="now">Now</option><option value="custom">Pick a time</option></Pick></div>
        {custom && <div><label htmlFor="sim-at">Scan time</label><input id="sim-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></div>}
      </div>
      <p><button type="button" disabled={!ready || busy} onClick={scan}>{busy ? "Scanning…" : "Scan"}</button></p>
      {err && <p className="err">{err}</p>}
      {res && out && (<div className={"sim-res" + (out.good ? " good" : "")} role="status">
        <b>ID {res.deviceUserId}{res.name ? ` · ${res.name}` : ""}</b><span>{out.text}</span>
        {res.flags.length > 0 && <small>Flagged: {res.flags.map((f) => FLAG[f] ?? f).join(", ")}</small>}
        <small><Link href="/staff/attendance">See it in Check-ins</Link></small>
      </div>)}
    </section>

    <section style={{ maxWidth: 720, marginTop: 28 }}>
      <div className="sec-head first" style={{ marginTop: 0 }}><h2>Recent fake scans</h2>{rows && rows.length > 0 && <button type="button" className="ghost small" onClick={clear}>Remove all fake visits</button>}</div>
      {rows === null ? <p className="mute">Loading…</p> : rows.length === 0 ? <p className="empty">No fake scans yet.</p> : (<table><thead><tr><th>Device ID</th><th>Person</th><th>Time</th><th>What happened</th></tr></thead><tbody>
        {rows.map((r) => (<tr key={r.id}><td className="num">{r.deviceUserId}</td><td>{r.name ?? <span className="mute">Nobody</span>}</td><td className="num">{when(r.at)}</td><td>{r.result ? (RESULT[r.result]?.text ?? r.result) : "Waiting"}</td></tr>))}</tbody></table>)}
    </section>
  </>);
}
