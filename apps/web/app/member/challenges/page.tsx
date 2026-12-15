"use client";
import { useCallback, useEffect, useState } from "react";
import { SocialTabs } from "../../../components/social-tabs";
import { api, errText } from "../../../lib/api";
import { fmtDay } from "../../../lib/member";

interface C { id: string; name: string; description: string | null; metric: string; target: number; startDate: string; endDate: string; rewardXp: number; rewardCoins: number; state: string; joined: boolean; participants: number; myValue: number | null; rewarded: boolean; canJoin: boolean }
interface Detail extends C { board: { personId: string; name: string; isMe: boolean; value: number; done: boolean; rank: number }[] }
const reward = (c: { rewardXp: number; rewardCoins: number }) => [c.rewardXp && `${c.rewardXp} XP`, c.rewardCoins && `${c.rewardCoins} coins`].filter(Boolean).join(" + ");
const goal = (c: C) => `${c.target} ${c.metric === "visits" ? (c.target === 1 ? "visit" : "visits") : "XP"}`;
const STATE: Record<string, string> = { running: "Running", upcoming: "Opens soon", ended: "Ended" };

export default function Challenges() {
  const [data, setData] = useState<{ canJoinAny: boolean; items: C[] } | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api("/me/challenges").then(setData).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const show = (id: string) => api<Detail>(`/me/challenges/${id}`).then(setOpen).catch((e) => setErr(errText(e)));
  const act = async (id: string, what: "join" | "leave") => { setErr(""); try { setOpen(await api(`/me/challenges/${id}/${what}`, "POST")); await load(); } catch (e) { setErr(errText(e)); } };
  if (!data) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const group = (s: string) => data.items.filter((c) => c.state === s);
  const card = (c: C) => {
    const pct = c.myValue != null ? Math.min(100, Math.round((c.myValue / c.target) * 100)) : 0;
    return (<li key={c.id} className={"m-chal " + c.state}>
      <div className="head"><div><div className="t">{c.name}</div><div className="mute">{fmtDay(c.startDate)} to {fmtDay(c.endDate)} · {c.participants} joined</div></div><span className={"pill" + (c.state === "ended" ? " off" : c.state === "upcoming" ? " flag" : "")}>{STATE[c.state]}</span></div>
      <p className="goal">Reach <b>{goal(c)}</b> for <b>{reward(c)}</b></p>
      {c.joined && c.myValue != null && <div className="m-goal"><span>{c.rewarded ? "Completed, reward paid" : `${c.myValue} of ${c.target}`}</span><div className="bar"><i style={{ width: pct + "%" }} /></div></div>}
      <div className="m-actions">
        {c.canJoin && <button onClick={() => act(c.id, "join")}>Join</button>}
        {c.joined && c.state === "upcoming" && <button className="ghost" onClick={() => act(c.id, "leave")}>Leave</button>}
        <button className="ghost" onClick={() => show(c.id)}>Details</button>
        {!c.joined && c.state === "upcoming" && !c.canJoin && <span className="mute">An active membership is needed to join.</span>}
      </div></li>);
  };
  return (<>
    <div className="page-head"><h1>Friends</h1></div>
    <SocialTabs />
    {err && <p className="err">{err}</p>}
    <p className="mute">Join before a challenge starts. Once it begins, its rules stay as they are for everyone.</p>
    {data.items.length === 0 && <div className="card"><p className="empty">No challenges right now. The studio will announce the next one.</p></div>}
    {["running", "upcoming", "ended"].map((s) => group(s).length > 0 && (<div key={s} className="card"><h2>{s === "running" ? "Running now" : s === "upcoming" ? "Coming up" : "Recently ended"}</h2><ul className="m-list">{group(s).map(card)}</ul></div>))}
    {open && (<div className="m-modal" role="dialog" aria-modal="true" aria-label={open.name} onClick={() => setOpen(null)}><div className="card m-wide" onClick={(e) => e.stopPropagation()}>
      <h2>{open.name}</h2>{open.description && <p>{open.description}</p>}
      <p className="mute">Reach {goal(open)} between {fmtDay(open.startDate)} and {fmtDay(open.endDate)}. Prize: {reward(open)}.</p>
      <h3>Who's in</h3>
      {open.board.length === 0 ? <p className="empty">No one yet.</p> : (<ol className="m-board plain">{open.board.map((r) => (<li key={r.personId} className={r.isMe ? "me" : ""}><span className="rk num">{r.rank}</span><span className="who">{r.name}{r.isMe && <small> you</small>}</span><span className="val num"><b>{r.value}</b> / {open.target}{r.done && " ✓"}</span></li>))}</ol>)}
      <p style={{ textAlign: "right" }}><button className="ghost" onClick={() => setOpen(null)}>Close</button></p></div></div>)}
  </>);
}
