"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";
import { PageSkel, TableSkel } from "../../../components/skeleton";
import { Pick, Stepper } from "../../../components/inputs";

interface C { id: string; name: string; description: string | null; metric: string; target: number; startDate: string; endDate: string; rewardXp: number; rewardCoins: number; state: string; settled: boolean; participants: number; locked: boolean }
interface Detail extends C { board: { personId: string; name: string; memberCode: string | null; value: number; rewarded: boolean }[] }
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const blank = () => ({ name: "", description: "", metric: "visits", target: "12", startDate: today(), endDate: today(), rewardXp: "100", rewardCoins: "50" });
const STATE: Record<string, string> = { upcoming: "Not started", running: "Running", ended: "Ended", cancelled: "Cancelled" };

export default function Challenges() {
  const [list, setList] = useState<C[] | null>(null);
  const [f, setF] = useState(blank()); const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = useCallback(() => api("/challenges").then(setList).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const body = () => ({ name: f.name, description: f.description || null, metric: f.metric, target: +f.target, startDate: f.startDate, endDate: f.endDate, rewardXp: +f.rewardXp || 0, rewardCoins: +f.rewardCoins || 0 });
  const save = async () => {
    setErr(""); setMsg("");
    try {
      if (editing) await api(`/challenges/${editing}`, "PATCH", body()); else await api("/challenges", "POST", body());
      setMsg(editing ? "Challenge updated." : "Challenge created. Members can join until its start date."); setF(blank()); setEditing(null); await load();
    } catch (e) { setErr(errText(e)); }
  };
  const edit = (c: C) => { setEditing(c.id); setMsg(""); setF({ name: c.name, description: c.description ?? "", metric: c.metric, target: String(c.target), startDate: c.startDate, endDate: c.endDate, rewardXp: String(c.rewardXp), rewardCoins: String(c.rewardCoins) }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const cancel = async (c: C) => { if (!confirm(`Cancel "${c.name}"? Nobody will be paid and members are told.`)) return; setErr(""); try { await api(`/challenges/${c.id}/cancel`, "POST"); await load(); setOpen(null); } catch (e) { setErr(errText(e)); } };
  const settle = async () => { setErr(""); try { const r = await api("/challenges/settle", "POST"); setMsg(r.settled ? `Paid out ${r.settled} finished challenge${r.settled > 1 ? "s" : ""}.` : "Nothing to pay out. Finished challenges are paid automatically after their last day."); await load(); } catch (e) { setErr(errText(e)); } };
  const view = (id: string) => api<Detail>(`/challenges/${id}`).then(setOpen).catch((e) => setErr(errText(e)));
  const editingLocked = !!editing && !!list?.find((c) => c.id === editing)?.locked;
  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (<>
    <div className="page-head"><h1>Challenges</h1><button className="ghost" onClick={settle}>Pay finished challenges now</button></div>
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    <div className="card edge-court">
      <h2>{editing ? "Edit challenge" : "New challenge"}</h2>
      {editingLocked && <p className="mute">This challenge has started. Its rules are locked; only the name and description can change.</p>}
      <div className="row">
        <div><label htmlFor="cn">Name</label><input id="cn" value={f.name} onChange={set("name")} maxLength={80} /></div>
        <div><label htmlFor="cm">Counts</label><Pick id="cm" value={f.metric} onChange={set("metric")} disabled={editingLocked}><option value="visits">Visit days</option><option value="xp">XP earned</option></Pick></div>
        <div><label htmlFor="ct">Target to complete</label><Stepper id="ct"  min={1} value={f.target} onChange={set("target")} disabled={editingLocked} /></div>
        <div />
        <div><label htmlFor="cs">Starts</label><input id="cs" type="date" value={f.startDate} min={today()} onChange={set("startDate")} disabled={editingLocked} /></div>
        <div><label htmlFor="ce">Ends</label><input id="ce" type="date" value={f.endDate} min={f.startDate} onChange={set("endDate")} disabled={editingLocked} /></div>
        <div><label htmlFor="cx">Reward XP</label><Stepper id="cx"  min={0} value={f.rewardXp} onChange={set("rewardXp")} disabled={editingLocked} /></div>
        <div><label htmlFor="cc">Reward coins</label><Stepper id="cc"  min={0} value={f.rewardCoins} onChange={set("rewardCoins")} disabled={editingLocked} /></div>
      </div>
      <label htmlFor="cd">Description (shown to members)</label><textarea id="cd" rows={2} value={f.description} onChange={set("description")} />
      <p className="mute">Rules lock on the start date. Everyone who reaches the target by the end date gets the reward once, automatically.</p>
      <p><button onClick={save} disabled={f.name.trim().length < 3}>{editing ? "Save changes" : "Create challenge"}</button>{editing && <> <button className="ghost" onClick={() => { setEditing(null); setF(blank()); }}>Cancel edit</button></>}</p>
    </div>
    <div className="card"><h2>All challenges</h2>
      {!list ? <TableSkel head={["Name", "Dates", "Goal", "Reward", "Joined", "Status", ""]} rows={4} /> : list.length === 0 ? <p className="empty">No challenges yet.</p> : (
        <table><thead><tr><th>Name</th><th>Dates</th><th>Goal</th><th>Reward</th><th>Joined</th><th>Status</th><th /></tr></thead><tbody>
          {list.map((c) => (<tr key={c.id}><td><strong>{c.name}</strong></td><td>{fmtDate(c.startDate)} to {fmtDate(c.endDate)}</td>
            <td>{c.target} {c.metric === "visits" ? "visits" : "XP"}</td><td>{[c.rewardXp && `${c.rewardXp} XP`, c.rewardCoins && `${c.rewardCoins} coins`].filter(Boolean).join(" + ")}</td>
            <td className="num">{c.participants}</td><td><span className={"pill" + (c.state === "cancelled" ? " bad" : c.state === "ended" ? " off" : c.state === "upcoming" ? " flag" : "")}>{STATE[c.state]}{c.settled ? ", paid" : ""}</span></td>
            <td style={{ whiteSpace: "nowrap" }}><button className="ghost small" onClick={() => view(c.id)}>Who joined</button> {c.state !== "cancelled" && <button className="ghost small" onClick={() => edit(c)}>Edit</button>}</td></tr>))}</tbody></table>)}
    </div>
    {open && (<div className="m-modal" role="dialog" aria-modal="true" aria-label={open.name} onClick={() => setOpen(null)}><div className="card m-wide" onClick={(e) => e.stopPropagation()}>
      <h2>{open.name}</h2><p className="mute">{STATE[open.state]} · target {open.target} {open.metric === "visits" ? "visits" : "XP"}</p>
      {open.board.length === 0 ? <p className="empty">No one has joined.</p> : <table><thead><tr><th>Member</th><th>Code</th><th>Progress</th><th /></tr></thead><tbody>
        {open.board.map((r) => <tr key={r.personId}><td>{r.name}</td><td>{r.memberCode}</td><td className="num">{r.value} / {open.target}</td><td>{r.rewarded ? <span className="pill">Paid</span> : r.value >= open.target ? <span className="pill flag">Reached</span> : null}</td></tr>)}</tbody></table>}
      <p style={{ textAlign: "right" }}>{open.state !== "cancelled" && !open.settled && <button className="danger" onClick={() => cancel(open)}>Cancel challenge</button>} <button className="ghost" onClick={() => setOpen(null)}>Close</button></p></div></div>)}
  </>);
}
