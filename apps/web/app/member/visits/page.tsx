"use client";
import { useCallback, useEffect, useState } from "react";
import { MonthGrid } from "../../../components/month-grid";
import { api, errText, timeOf } from "../../../lib/api";
import { fmtDate, fmtDay, fmtMonth, mins, RewardsSummary, shiftMonth } from "../../../lib/member";

interface Att {
  month: string; visitDays: string[]; visits: number; thisWeek: number; thisYear: number; visitGoal: number | null;
  sessions: { id: string; day: string; checkInAt: string; checkOutAt: string | null; minutes: number | null; autoClosed: boolean; open: boolean }[];
}
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export default function Visits() {
  const today = istToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [a, setA] = useState<Att | null>(null);
  const [goal, setGoal] = useState("");
  const [rw, setRw] = useState<RewardsSummary | null>(null);
  const [ach, setAch] = useState<{ name: string; description: string; earnedAt: string | null }[]>([]);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api<Att>(`/me/attendance?month=${month}`).then(setA).catch((e) => setErr(errText(e))), [month]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api("/me/rewards").then(setRw).catch(() => {}); api("/me/achievements").then(setAch).catch(() => {}); }, []);
  const saveGoal = async () => {
    setErr(""); setMsg("");
    try {
      if (goal.trim() === "") await api("/me/goal/visits", "DELETE"); else await api("/me/goal/visits", "PUT", { target: Number(goal) });
      setMsg(goal.trim() === "" ? "Goal removed" : "Goal saved"); setGoal(""); load();
    } catch (e) { setErr(errText(e)); }
  };
  return (<>
    <div className="page-head"><h1>Visits</h1></div>
    {err && <p className="err">{err}</p>}
    {a && (<div className="m-split">
      <div className="card">
        <div className="m-stepper">
          <button className="ghost small" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>Back</button>
          <h2>{fmtMonth(month)}</h2>
          <button className="ghost small" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}>Next</button>
        </div>
        <div className="m-nums"><div><b>{a.visits}</b><span>this month</span></div><div><b>{a.thisWeek}</b><span>this week</span></div><div><b>{a.thisYear}</b><span>this year</span></div></div>
        {rw && <p style={{ marginBottom: 12 }}>Streak: <strong>{rw.streak.current} {rw.streak.current === 1 ? "week" : "weeks"}</strong> (best {rw.streak.longest}). {rw.streak.weekVisits} of {rw.streak.target} visits this week.</p>}
        <MonthGrid month={month} visitDays={a.visitDays} today={today} />
        <h3 style={{ marginTop: 22 }}>Monthly goal</h3>
        <p className="mute">{a.visitGoal ? `Your goal is ${a.visitGoal} visits a month.` : "You haven't set a goal yet."}</p>
        <div style={{ display: "flex", gap: 8 }}>
          <input type="number" min={1} max={31} inputMode="numeric" placeholder={a.visitGoal ? "New goal, or empty to remove" : "Visits per month"} value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Monthly visit goal" />
          <button onClick={saveGoal} disabled={!goal && !a.visitGoal}>Save</button>
        </div>
        {msg && <p className="ok">{msg}</p>}
      </div>
      <div>
      {ach.some((x) => x.earnedAt) && (<div className="card"><h2>Milestones reached</h2>
        <ul className="m-list">{ach.filter((x) => x.earnedAt).map((x) => <li key={x.name}><span className="t">{x.name}</span> <span className="mute">· {fmtDate(x.earnedAt!)}</span></li>)}</ul></div>)}
      <div className="card">
        <h2>Check-ins</h2>
        {a.sessions.length === 0 ? <p className="empty">No visits in {fmtMonth(month)}.</p> : (
          <ul className="m-list">{a.sessions.map((s) => (
            <li key={s.id}><div className="t">{fmtDay(s.day)}</div>
              <div>{timeOf(s.checkInAt)}{s.checkOutAt ? ` to ${timeOf(s.checkOutAt)}` : s.open ? " · still inside" : ""}{s.minutes != null ? ` · ${mins(s.minutes)}` : ""}</div>
              {s.autoClosed && <div className="mute">Check-out was added automatically because no exit scan was recorded.</div>}</li>))}</ul>)}
      </div>
      </div>
    </div>)}
  </>);
}
