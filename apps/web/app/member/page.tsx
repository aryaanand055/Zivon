"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MonthGrid } from "../../components/month-grid";
import { api, errText, money } from "../../lib/api";
import { fmtDate, fmtMonth, Membership, RewardsSummary, STATUS_TEXT } from "../../lib/member";

interface Home {
  name: string; memberCode: string; month: string; today: string; visitDays: string[]; visitsThisMonth: number; totalVisits: number;
  lastVisitAt: string | null; visitGoal: number | null; membership: Membership | null; unreadNotifications: number;
  announcements: { id: string; title: string; body: string; publishFrom: string }[];
}

function Pass({ m }: { m: Membership | null }) {
  if (!m) return (
    <div className="m-pass quiet"><div className="big">—</div><div>
      <h2>No membership yet</h2><p>See the plans under Membership, then ask at the front desk to start one.</p></div></div>);
  const sessions = m.sessionsLeft != null && !(m.daysLeft != null && m.sessionsTotal == null);
  const big = m.status === "active" || m.status === "paused" ? (sessions ? m.sessionsLeft : m.daysLeft) : null;
  const unit = sessions ? "sessions left" : "days left";
  const quiet = big == null;
  return (
    <div className={"m-pass" + (quiet ? " quiet" : "")}>
      <div><div className="big">{big ?? "·"}</div>{big != null && <div className="unit">{unit}</div>}</div>
      <div>
        <h2>{m.name}</h2>
        <p>{STATUS_TEXT[m.status]}{m.endDate ? ` · until ${fmtDate(m.endDate)}` : ""}{m.sessionsTotal != null && m.sessionsUsed != null ? ` · ${m.sessionsUsed} of ${m.sessionsTotal} sessions used` : ""}</p>
        {m.status === "pending" && <p>It starts once at least half is paid at the front desk.</p>}
      </div>
      {m.balanceDuePaise > 0 && <div className="due">Balance due {money(m.balanceDuePaise)}. Pay at the front desk.</div>}
    </div>);
}

export default function HomePage() {
  const [h, setH] = useState<Home | null>(null);
  const [rw, setRw] = useState<RewardsSummary | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<Home>("/me/home").then(setH).catch((e) => setErr(errText(e))); api<RewardsSummary>("/me/rewards").then(setRw).catch(() => {}); }, []);
  if (err) return <p className="err">{err}</p>;
  if (!h) return <p className="mute">Loading…</p>;
  const pct = h.visitGoal ? Math.min(100, Math.round((h.visitsThisMonth / h.visitGoal) * 100)) : 0;
  return (<>
    <div className="m-hello"><h1>Hi, {h.name.split(" ")[0]}</h1><span className="mute">{h.memberCode}{h.lastVisitAt ? ` · last visit ${fmtDate(h.lastVisitAt)}` : " · no visits yet"}</span></div>
    <Pass m={h.membership} />
    {rw && (<Link href="/member/rewards" className="m-rank" style={{ textDecoration: "none", color: "#fff" }} aria-label="Open rewards">
      <div><b>{rw.level}</b><span>level</span></div>
      <div className="grow"><div className="bar"><i style={{ width: Math.min(100, Math.round((rw.xpIntoLevel / rw.xpForNextLevel) * 100)) + "%" }} /></div>
        <span>{rw.xpIntoLevel} of {rw.xpForNextLevel} XP · {rw.streak.current}-week streak · {rw.streak.weekVisits} of {rw.streak.target} visits this week</span></div>
      <div><b>{rw.coins}</b><span>coins</span></div>
    </Link>)}
    <div className="m-split">
      <div className="card">
        <h2>{fmtMonth(h.month)}</h2>
        <div className="m-nums"><div><b>{h.visitsThisMonth}</b><span>visits this month</span></div><div><b>{h.totalVisits}</b><span>visits in total</span></div></div>
        <MonthGrid month={h.month} visitDays={h.visitDays} today={h.today} small />
        {h.visitGoal ? (
          <div className="m-goal"><span>{h.visitsThisMonth >= h.visitGoal ? "Goal reached" : `${h.visitGoal - h.visitsThisMonth} to go`} of your {h.visitGoal}-visit goal</span><div className="bar"><i style={{ width: pct + "%" }} /></div></div>
        ) : <p className="mute" style={{ marginTop: 14 }}>Set a monthly visit goal on the <Link href="/member/visits">Visits</Link> page.</p>}
      </div>
      <div className="card">
        <h2>From the studio</h2>
        {h.announcements.length === 0 ? <p className="empty">Nothing new right now.</p> : (
          <ul className="m-list">{h.announcements.map((a) => <li key={a.id}><div className="t">{a.title}</div><div>{a.body}</div><div className="mute">{fmtDate(a.publishFrom)}</div></li>)}</ul>)}
        {h.unreadNotifications > 0 && <p><Link href="/member/notifications">{h.unreadNotifications} unread {h.unreadNotifications === 1 ? "alert" : "alerts"}</Link></p>}
      </div>
    </div>
  </>);
}
