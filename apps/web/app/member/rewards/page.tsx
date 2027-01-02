"use client";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDay, CharacterData, RewardsSummary, TYPE_LABEL } from "../../../lib/member";

export default function Rewards() {
  const [r, setR] = useState<RewardsSummary | null>(null);
  const [ch, setCh] = useState<CharacterData | null>(null);
  const [tab, setTab] = useState<"unlocks" | "history">("unlocks");
  const [err, setErr] = useState("");
  useEffect(() => { Promise.all([api("/me/rewards"), api("/me/character")]).then(([a, b]) => { setR(a); setCh(b); }).catch((e) => setErr(errText(e))); }, []);
  if (!r || !ch) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const pct = Math.min(100, Math.round((r.xpIntoLevel / r.xpForNextLevel) * 100));
  const s = r.streak;
  const locked = [...ch.locked].sort((a, b) => (a.minLevel ?? 999) - (b.minLevel ?? 999) || a.name.localeCompare(b.name));
  return (<>
    <div className="page-head"><h1>Rewards</h1></div>
    <div className="m-rank">
      <div><b>{r.level}</b><span>level</span></div>
      <div className="grow"><div className="bar"><i style={{ width: pct + "%" }} /></div><span>{r.xpIntoLevel} of {r.xpForNextLevel} XP to level {r.level + 1}</span></div>
      <div><b>{r.xp}</b><span>XP</span></div>
    </div>
    <div className="card edge-court">
      <h2>This week</h2>
      <div className="m-week" aria-label={`${s.weekVisits} of ${s.target} visits this week`}>
        {Array.from({ length: s.target }).map((_, i) => <i key={i} className={i < s.weekVisits ? "on" : ""} />)}
      </div>
      <p>{s.weekVisits} of {s.target} visits. You have {s.freezesLeft} of {s.freezesPerWeek} freezes left this week, so a busy week doesn't end your streak. Streak: <strong>{s.current} {s.current === 1 ? "week" : "weeks"}</strong> (best {s.longest}).</p>
    </div>
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === "unlocks"} onClick={() => setTab("unlocks")}>Unlocks</button>
      <button role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>Activity</button>
    </div>
    {tab === "history" ? (
      <div className="card">
        {r.recent.length === 0 ? <p className="empty">Nothing yet. Every visit earns XP.</p> : (
          <ul className="m-list">{r.recent.map((l) => (<li key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>{l.reason}<div className="mute">{fmtDay(l.at)}</div></span><span className="num t" style={{ color: l.amount < 0 ? "var(--bad)" : "var(--turf)" }}>{l.amount > 0 ? "+" : ""}{l.amount} XP</span></li>))}</ul>)}
      </div>
    ) : (<>
      <p className="mute">Visits earn XP, and XP raises your level. New outfits, entrances and effects unlock on their own as you level up. <a href="/member/character">Open my character</a></p>
      {locked.length === 0 ? <div className="card"><p className="empty">You've unlocked everything. Nice.</p></div> : (
        <div className="card">
          <h2>Coming up</h2>
          <ul className="m-list">
            {locked.slice(0, 40).map((i) => (
              <li key={i.id} className="m-item"><div><div className="t">{i.name}</div><div className="mute">{TYPE_LABEL[i.type] ?? i.type}{i.description ? ` · ${i.description}` : ""}</div></div>
                <div className="num mute" style={{ textAlign: "right" }}>{i.lockedBy}</div></li>))}
          </ul>
        </div>)}
    </>)}
  </>);
}
