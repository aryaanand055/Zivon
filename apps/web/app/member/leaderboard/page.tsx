"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SocialTabs } from "../../../components/social-tabs";
import { api, errText } from "../../../lib/api";
import { fmtDay } from "../../../lib/member";

interface Row { personId: string; name: string; isMe: boolean; level: number; value: number; rank: number }
interface Board { metric: string; period: string; from: string; to: string; unit: string; rows: Row[]; note: string | null }
const METRICS: [string, string][] = [["visits", "Visits"], ["xp", "XP"], ["streak", "Streak"]];

export default function Leaderboard() {
  const [metric, setMetric] = useState("visits"); const [period, setPeriod] = useState("week");
  const [b, setB] = useState<Board | null>(null); const [err, setErr] = useState("");
  useEffect(() => { setErr(""); api<Board>(`/me/leaderboard?metric=${metric}&period=${period}`).then(setB).catch((e) => setErr(errText(e))); }, [metric, period]);
  const streak = metric === "streak";
  return (<>
    <div className="page-head"><h1>Friends</h1></div>
    <SocialTabs />
    <div className="m-controls">
      <div role="group" aria-label="Ranking by">{METRICS.map(([v, l]) => <button key={v} className="m-chip" aria-pressed={metric === v} onClick={() => setMetric(v)}>{l}</button>)}</div>
      {!streak && <div role="group" aria-label="Period">{[["week", "This week"], ["month", "This month"]].map(([v, l]) => <button key={v} className="m-chip" aria-pressed={period === v} onClick={() => setPeriod(v)}>{l}</button>)}</div>}
    </div>
    {err && <p className="err">{err}</p>}
    {!b ? <p className="mute">Loading…</p> : (<>
      {b.note && <p className="m-note">{b.note}</p>}
      <div className="card m-board">
        <p className="mute" style={{ marginTop: 0 }}>{streak ? "Weeks in a row hitting the weekly target." : `${fmtDay(b.from)} to ${fmtDay(b.to)}.`} You and friends who share their ranking.</p>
        {b.rows.length <= 1 ? <p className="empty">Add friends to see how you compare. <Link href="/member/friends">Find friends</Link></p> : null}
        <ol>
          {b.rows.map((r) => (
            <li key={r.personId} className={(r.isMe ? "me " : "") + (r.rank <= 3 && r.value > 0 ? `top top${r.rank}` : "")}>
              <span className="rk num">{r.rank}</span>
              <span className="who">{r.isMe ? <>{r.name} <small>you</small></> : <Link href={`/member/friends/${r.personId}`}>{r.name}</Link>}<small className="mute"> level {r.level}</small></span>
              <span className="val num"><b>{r.value}</b> {b.unit}</span>
            </li>))}
        </ol>
      </div>
    </>)}
  </>);
}
