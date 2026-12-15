"use client";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";

interface A { id: string; name: string; description: string; threshold: number; ruleType: string; earnedAt: string | null; progress: number }
const UNIT: Record<string, string> = { visits: "visits", streak_weeks: "weeks in a row", level: "level" };

export default function Achievements() {
  const [list, setList] = useState<A[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/me/achievements").then(setList).catch((e) => setErr(errText(e))); }, []);
  if (!list) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const got = list.filter((a) => a.earnedAt), next = list.filter((a) => !a.earnedAt);
  return (<>
    <div className="page-head"><h1>Achievements</h1><span className="mute">{got.length} of {list.length} earned</span></div>
    <div className="m-split">
      <div className="card">
        <h2>Earned</h2>
        {got.length === 0 ? <p className="empty">Your first achievement is one visit away.</p> : (
          <ul className="m-list">{got.map((a) => <li key={a.id}><div className="t">{a.name}</div><div>{a.description}</div><div className="mute">{fmtDate(a.earnedAt!)}</div></li>)}</ul>)}
      </div>
      <div className="card">
        <h2>Next up</h2>
        {next.length === 0 ? <p className="empty">You've earned everything. More will come.</p> : (
          <ul className="m-list">{next.map((a) => (<li key={a.id}><div className="t">{a.name}</div><div className="mute">{a.description}</div>
            <div className="m-goal"><span>{a.progress} of {a.threshold} {UNIT[a.ruleType]}</span><div className="bar"><i style={{ width: Math.round((a.progress / a.threshold) * 100) + "%" }} /></div></div></li>))}</ul>)}
      </div>
    </div>
  </>);
}
