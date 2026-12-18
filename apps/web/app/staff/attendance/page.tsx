"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { api, errText, FLAG_TEXT, timeOf } from "../../../lib/api";
import { PageSkel, TableSkel } from "../../../components/skeleton";

interface Sess { id: string; checkInAt: string; checkOutAt: string | null; status: string; source: string; closeSource: string | null; flags: string[]; isFirstOfDay: boolean; reviewedAt: string | null;
  person: { id: string; fullName: string; member: { memberCode: string } | null; staff: { role: string } | null } }
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const toIso = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();

export default function Attendance() {
  const [tab, setTab] = useState<"member" | "staff">("member");
  const [date, setDate] = useState(istToday());
  const [rows, setRows] = useState<Sess[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ reason: "", out: "" });
  const [impact, setImpact] = useState<{ sessionsReturned: { package: string }[]; rewardEligible: boolean } | null>(null);
  const [add, setAdd] = useState({ show: false, q: "", personId: "", name: "", time: "", out: "", reason: "" });
  const [hits, setHits] = useState<{ id: string; fullName: string; memberCode: string }[]>([]);
  const [flagged, setFlagged] = useState<Sess[] | null>(null);
  const loadFlagged = useCallback(() => api<Sess[]>("/attendance/flagged").then(setFlagged).catch(() => setFlagged([])), []);
  useEffect(() => { loadFlagged(); }, [loadFlagged]);
  const reviewScan = async (id: string) => { try { await api(`/attendance/sessions/${id}/review`, "POST", {}); loadFlagged(); } catch (e) { setError(errText(e)); } };
  const [msg, setMsg] = useState(""); const [error, setError] = useState("");
  const load = useCallback(() => api<Sess[]>(`/attendance/sessions?date=${date}&kind=${tab}`).then(setRows).catch((e) => { setRows([]); setError(errText(e)); }), [date, tab]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useEffect(() => { if (add.q.length < 2) return setHits([]); const t = setTimeout(() => api<any[]>(`/people?q=${encodeURIComponent(add.q)}`).then(setHits), 250); return () => clearTimeout(t); }, [add.q]);

  const run = async (fn: () => Promise<unknown>, ok: string) => { setError(""); setMsg(""); try { await fn(); setMsg(ok); setOpen(null); setImpact(null); await load(); } catch (e) { setError(errText(e)); } };
  const openRow = async (s: Sess) => { setOpen(open === s.id ? null : s.id); setForm({ reason: "", out: "" }); setImpact(open === s.id ? null : await api(`/attendance/sessions/${s.id}/impact`)); };

  return (<>
    <div className="page-head"><h1>Attendance</h1>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}><label style={{ margin: 0 }} htmlFor="day">Day</label>
        <input id="day" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
        <button onClick={() => setAdd({ ...add, show: !add.show })} className="ghost">Add a missed visit</button></div></div>
    {msg && <p className="ok">{msg}</p>}{error && <p className="err">{error}</p>}

    {add.show && (<section className="card edge-court"><h2>Add a missed visit</h2>
      <p className="mute">Use this when someone forgot to scan. The reason is kept in the history.</p>
      <label>Member</label><input placeholder="Search by name, phone or member ID" value={add.personId ? add.name : add.q} onChange={(e) => setAdd({ ...add, q: e.target.value, personId: "", name: "" })} />
      {!add.personId && hits.map((h) => <div key={h.id}><button className="ghost small" style={{ marginTop: 4 }} onClick={() => setAdd({ ...add, personId: h.id, name: `${h.fullName} (${h.memberCode})` })}>{h.fullName} · {h.memberCode}</button></div>)}
      <div className="row"><div><label>In at (on {date})</label><input type="time" value={add.time} onChange={(e) => setAdd({ ...add, time: e.target.value })} /></div>
        <div><label>Out at (optional)</label><input type="time" value={add.out} onChange={(e) => setAdd({ ...add, out: e.target.value })} /></div></div>
      <label>Reason</label><input value={add.reason} onChange={(e) => setAdd({ ...add, reason: e.target.value })} placeholder="For example: fingerprint failed at the door" />
      <p><button disabled={!add.personId || !add.time || add.reason.length < 3} onClick={() => run(() => api("/attendance/sessions", "POST", { personId: add.personId, checkInAt: toIso(date, add.time), checkOutAt: add.out ? toIso(date, add.out) : undefined, reason: add.reason }), "Visit added").then(() => setAdd({ show: false, q: "", personId: "", name: "", time: "", out: "", reason: "" }))}>Add visit</button></p></section>)}

    <section className={"card" + (flagged?.length ? " edge-flag" : "")} aria-labelledby="flag-h">
      <h2 id="flag-h">Scans to review{flagged?.length ? ` (${flagged.length})` : ""}</h2>
      {flagged === null ? <p className="mute">Loading…</p> : flagged.length === 0 ? <p className="empty">Nothing to review. Scans outside opening hours, on holidays, or without an active membership show up here.</p> : (
        <ul className="roster">{flagged.map((s) => (<li key={s.id}>
          <span className="name"><Link href={`/staff/members/${s.person.id}`}>{s.person.fullName}</Link>
            <span className="mute num when"> · {new Date(s.checkInAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} {timeOf(s.checkInAt)}</span></span>
          {s.flags.map((f) => <span key={f} className="pill flag">{FLAG_TEXT[f] ?? f}</span>)}
          <button className="ghost small" onClick={() => reviewScan(s.id)}>Mark reviewed</button></li>))}</ul>)}
    </section>

    <section className="card">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "member"} onClick={() => setTab("member")}>Members</button>
        <button role="tab" aria-selected={tab === "staff"} onClick={() => setTab("staff")}>Staff</button></div>
      {rows === null ? <TableSkel head={["Name", "In", "Out", "Notes", ""]} rows={6} /> : rows.length === 0 ? <p className="empty">No {tab === "member" ? "member visits" : "staff attendance"} on this day.</p> : (
        <table><thead><tr><th>Name</th><th>In</th><th>Out</th><th>Notes</th><th /></tr></thead><tbody>
          {rows.map((s) => (<Fragment key={s.id}>
            <tr style={s.status === "voided" ? { opacity: 0.5 } : undefined}>
              <td><Link href={`/staff/members/${s.person.id}`}>{s.person.fullName}</Link><div className="mute">{s.person.member?.memberCode ?? s.person.staff?.role}</div></td>
              <td className="num">{timeOf(s.checkInAt)}</td>
              <td className="num">{s.checkOutAt ? timeOf(s.checkOutAt) : s.status === "open" ? "Still inside" : ""}{s.closeSource === "system_autoclose" && <div className="mute">Closed automatically</div>}</td>
              <td>{s.status === "voided" && <span className="pill off">voided</span>}{s.source === "manual" && <span className="pill off">added by staff</span>}
                {s.flags.map((f) => <span key={f} className={"pill " + (s.reviewedAt ? "off" : "flag")}>{FLAG_TEXT[f] ?? f}</span>)}</td>
              <td>{s.status !== "voided" && <button className="ghost small" onClick={() => openRow(s)}>{open === s.id ? "Close" : "Correct"}</button>}</td></tr>
            {open === s.id && (<tr><td colSpan={5}><div className="card edge-court" style={{ margin: "4px 0 10px" }}>
              <label>Reason (required)</label><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
              {s.status === "open" && <><label>Check out at</label><input type="time" value={form.out} onChange={(e) => setForm({ ...form, out: e.target.value })} style={{ maxWidth: 160 }} /></>}
              {impact && (impact.sessionsReturned.length > 0 || impact.rewardEligible) && <p className="mute">Removing this visit gives back {impact.sessionsReturned.length ? impact.sessionsReturned.map((x) => `1 session of ${x.package}`).join(", ") : "no sessions"}{impact.rewardEligible ? " and takes away today's visit credit" : ""}.</p>}
              <p>{s.status === "open" && <><button disabled={form.reason.length < 3 || !form.out} onClick={() => run(() => api(`/attendance/sessions/${s.id}`, "PATCH", { checkOutAt: toIso(date, form.out), reason: form.reason }), "Checked out")}>Check out</button>{" "}</>}
                <button className="danger" disabled={form.reason.length < 3} onClick={() => run(() => api(`/attendance/sessions/${s.id}/void`, "POST", { reason: form.reason }), "Visit removed")}>Remove visit</button></p></div></td></tr>)}
          </Fragment>))}
        </tbody></table>)}
    </section></>);
}
