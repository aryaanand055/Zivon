"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText, timeOf } from "../../../lib/api";
import { useUser } from "../../../lib/user-context";
import { fmtDay, fmtDate, mins } from "../../../lib/member";
import { PageSkel, TableSkel } from "../../../components/skeleton";
import { Pick, Select } from "../../../components/inputs";

interface S { id: string; fullName: string; phone: string; email: string | null; role: "admin" | "trainer"; active: boolean; deviceUserId: string | null; lastLoginAt: string | null; clients: number }
interface Att { from: string; to: string; summary: { personId: string; name: string; role: string | null; daysPresent: number; visits: number; totalMinutes: number; autoClosed: number }[];
  rows: { id: string; name: string; day: string; checkInAt: string; checkOutAt: string | null; minutes: number | null; closeSource: string | null; flags: string[] }[] }
const blank = { fullName: "", phone: "", email: "", role: "trainer", deviceUserId: "" };
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 330 * 60_000 - n * 86400_000).toISOString().slice(0, 10);

export default function Team() {
  const me = useUser();
  const [tab, setTab] = useState<"people" | "attendance">("people");
  const [list, setList] = useState<S[] | null>(null);
  const [form, setForm] = useState(blank); const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<S | null>(null); const [ed, setEd] = useState(blank);
  const [deact, setDeact] = useState<{ id: string; reason: string } | null>(null);
  const [notice, setNotice] = useState<{ title: string; pw: string } | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [from, setFrom] = useState(daysAgo(29)); const [to, setTo] = useState(istToday());
  const [att, setAtt] = useState<Att | null>(null); const [who, setWho] = useState("");

  const load = useCallback(() => api<S[]>("/staff").then(setList).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab !== "attendance") return;
    api<Att>(`/staff/attendance?from=${from}&to=${to}${who ? `&personId=${who}` : ""}`).then(setAtt).catch((e) => setErr(errText(e)));
  }, [tab, from, to, who]);

  const run = async (fn: () => Promise<any>, ok?: (r: any) => void) => { setErr(""); setMsg(""); try { const r = await fn(); ok?.(r); await load(); } catch (e) { setErr(errText(e)); } };
  const create = () => run(() => api("/staff", "POST", { ...form, deviceUserId: form.deviceUserId || undefined }), (r) => { setNotice({ title: `${r.fullName} added`, pw: r.defaultPassword }); setForm(blank); setAdding(false); });
  const save = () => run(() => api(`/staff/${edit!.id}`, "PATCH", { fullName: ed.fullName, phone: ed.phone, email: ed.email, role: ed.role, deviceUserId: ed.deviceUserId || null }), () => { setEdit(null); setMsg("Saved."); });
  const setActive = (id: string, active: boolean, reason?: string) => run(() => api(`/staff/${id}/active`, "POST", { active, reason }), () => { setDeact(null); setMsg(active ? "Reactivated." : "Deactivated. They are logged out everywhere."); });
  const reset = (s: S) => run(() => api(`/staff/${s.id}/reset-password`, "POST"), (r) => setNotice({ title: `Password reset for ${s.fullName}`, pw: r.defaultPassword }));
  const open = (s: S) => { setEdit(s); setEd({ fullName: s.fullName, phone: s.phone, email: s.email ?? "", role: s.role, deviceUserId: s.deviceUserId ?? "" }); };
  const fields = (v: typeof blank, set: (x: typeof blank) => void, isNew: boolean) => (<>
    <div className="row"><div><label>Full name</label><input value={v.fullName} onChange={(e) => set({ ...v, fullName: e.target.value })} /></div>
      <div><label>Role</label><Pick value={v.role} onChange={(e) => set({ ...v, role: e.target.value })} disabled={!isNew && edit?.id === me.id}><option value="trainer">Trainer</option><option value="admin">Admin</option></Pick></div></div>
    <div className="row"><div><label>Phone (10 digits)</label><input inputMode="numeric" value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} /></div>
      <div><label>Email</label><input type="email" value={v.email} onChange={(e) => set({ ...v, email: e.target.value })} /></div></div>
    <label>Device user ID <span className="mute">(as enrolled on the fingerprint device; links their scans to this person)</span></label>
    <input value={v.deviceUserId} onChange={(e) => set({ ...v, deviceUserId: e.target.value })} style={{ maxWidth: 220 }} />
  </>);

  return (<>
    <div className="page-head"><h1>Staff</h1>{tab === "people" && <button onClick={() => { setAdding(!adding); setNotice(null); }}>{adding ? "Close" : "Add staff"}</button>}</div>
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === "people"} onClick={() => setTab("people")}>People</button>
      <button role="tab" aria-selected={tab === "attendance"} onClick={() => setTab("attendance")}>Staff attendance</button>
    </div>
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    {notice && <section className="card edge-court"><h2>{notice.title}</h2>
      <p>Temporary password: <strong className="num">{notice.pw}</strong>. They must change it at first login. Share it in person.</p>
      <button className="ghost small" onClick={() => setNotice(null)}>Done</button></section>}

    {tab === "people" && (<>
      {adding && <section className="card"><h2>New staff member</h2>{fields(form, setForm, true)}
        <p className="mute">Their password starts as ZIVON plus the last four digits of their phone, with a forced change at first login.</p>
        <button onClick={create} disabled={form.fullName.trim().length < 2 || form.phone.replace(/\D/g, "").length < 10 || !form.email}>Add {form.role}</button></section>}
      {edit && <section className="card edge-court"><h2>Edit {edit.fullName}</h2>{fields(ed, setEd, false)}
        {ed.role !== edit.role && <p className="err">Changing the role logs them out so it takes effect at once.</p>}
        <div style={{ display: "flex", gap: 8 }}><button onClick={save}>Save</button><button className="ghost" onClick={() => setEdit(null)}>Cancel</button></div></section>}
      <div className="card scroll-x">{list === null ? <TableSkel head={["Name", "Role", "Contact", "Device ID", "Clients", "Last login", ""]} rows={5} /> : <table><thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Device ID</th><th className="r">Clients</th><th>Last login</th><th /></tr></thead><tbody>
        {list.map((s) => (<tr key={s.id}>
          <td><strong>{s.fullName}</strong>{s.id === me.id && <span className="mute"> (you)</span>}{!s.active && <> <span className="pill off">Deactivated</span></>}</td>
          <td><span className={"pill" + (s.role === "admin" ? "" : " flag")}>{s.role === "admin" ? "Admin" : "Trainer"}</span></td>
          <td>{s.phone}<div className="mute">{s.email}</div></td>
          <td>{s.deviceUserId ?? <span className="mute">not linked</span>}</td>
          <td className="r">{s.role === "trainer" ? s.clients : ""}</td>
          <td>{s.lastLoginAt ? fmtDate(s.lastLoginAt) : <span className="mute">never</span>}</td>
          <td style={{ whiteSpace: "nowrap" }}>
            {deact?.id === s.id ? (<><input placeholder="Reason" value={deact.reason} onChange={(e) => setDeact({ id: s.id, reason: e.target.value })} style={{ width: 150, marginRight: 6 }} />
              <button className="small" disabled={deact.reason.trim().length < 3} onClick={() => setActive(s.id, false, deact.reason)}>Confirm</button> <button className="ghost small" onClick={() => setDeact(null)}>Cancel</button></>) : (<>
              <button className="ghost small" onClick={() => open(s)}>Edit</button>{" "}
              <button className="ghost small" onClick={() => reset(s)}>Reset password</button>{" "}
              {s.active ? s.id !== me.id && <button className="ghost small" onClick={() => setDeact({ id: s.id, reason: "" })}>Deactivate</button> : <button className="ghost small" onClick={() => setActive(s.id, true)}>Reactivate</button>}</>)}
          </td></tr>))}
      </tbody></table>}</div>
    </>)}

    {tab === "attendance" && (<>
      <div className="toolbar">
        <div><label htmlFor="f">From</label><input id="f" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label htmlFor="t">To</label><input id="t" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
        <div><label htmlFor="w">Person</label><Select id="w" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{(list ?? []).map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</Select></div>
      </div>
      {!att ? <TableSkel head={["Name", "Days present", "Visits", "Time on site", "Auto-closed"]} rows={5} /> : <>
        <div className="card scroll-x"><h2>Summary</h2>
          {att.summary.length === 0 ? <p className="empty">No staff visits in this period.</p> : (
            <table><thead><tr><th>Name</th><th className="r">Days present</th><th className="r">Visits</th><th className="r">Time on site</th><th className="r">Auto-closed</th></tr></thead><tbody>
              {att.summary.map((x) => <tr key={x.personId}><td><strong>{x.name}</strong> <span className="mute">{x.role}</span></td><td className="r">{x.daysPresent}</td><td className="r">{x.visits}</td><td className="r">{mins(x.totalMinutes)}</td>
                <td className="r">{x.autoClosed || ""}</td></tr>)}</tbody></table>)}
          <p className="mute">Auto-closed visits had no check-out scan, so their time on site is not counted.</p>
        </div>
        <div className="card scroll-x"><h2>Every visit</h2>
          {att.rows.length === 0 ? <p className="empty">Nothing to show.</p> : (
            <table><thead><tr><th>Day</th><th>Name</th><th>In</th><th>Out</th><th className="r">Time</th></tr></thead><tbody>
              {att.rows.map((r) => <tr key={r.id}><td>{fmtDay(r.day)}</td><td>{r.name}</td><td className="num">{timeOf(r.checkInAt)}</td>
                <td className="num">{r.checkOutAt ? timeOf(r.checkOutAt) : <span className="pill flag">Still in</span>}{r.closeSource === "system_autoclose" && <span className="mute"> auto</span>}</td>
                <td className="r">{mins(r.closeSource === "system_autoclose" ? null : r.minutes)}</td></tr>)}</tbody></table>)}
        </div></>}
    </>)}
  </>);
}
