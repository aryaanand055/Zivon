"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SocialTabs } from "../../../components/social-tabs";
import { api, errText } from "../../../lib/api";

interface F { friendshipId: string; personId: string; name: string; level: number }
interface Overview { friends: F[]; incoming: F[]; outgoing: F[] }
interface Hit { personId: string; name: string; level: number; relation: "none" | "requested" | "incoming" | "friends" }

export default function Friends() {
  const [o, setO] = useState<Overview | null>(null);
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[] | null>(null);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = useCallback(() => api<Overview>("/me/friends").then(setO).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, ok?: string) => { setErr(""); setMsg(""); try { await fn(); if (ok) setMsg(ok); await load(); } catch (e) { setErr(errText(e)); } };
  const search = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); setMsg(""); try { setHits(await api(`/me/friends/search?q=${encodeURIComponent(q)}`)); } catch (x) { setErr(errText(x)); } };
  const add = (h: Hit) => run(async () => { await api("/me/friends/requests", "POST", { personId: h.personId }); setHits((l) => l && l.map((x) => (x.personId === h.personId ? { ...x, relation: x.relation === "incoming" ? "friends" : "requested" } : x))); }, `Request sent to ${h.name}.`);
  if (!o) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>Friends</h1></div>
    <SocialTabs />
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    {o.incoming.length > 0 && (
      <div className="card edge-flag"><h2>Requests for you</h2>
        <ul className="m-list">{o.incoming.map((f) => (<li key={f.friendshipId} className="m-item"><div><div className="t">{f.name}</div><div className="mute">Level {f.level}</div></div>
          <div className="m-actions"><button onClick={() => run(() => api(`/me/friends/requests/${f.friendshipId}/accept`, "POST"), `You and ${f.name} are friends.`)}>Accept</button>
            <button className="ghost" onClick={() => run(() => api(`/me/friends/requests/${f.friendshipId}`, "DELETE"))}>Decline</button></div></li>))}</ul></div>)}
    <div className="m-split">
      <div className="card"><h2>Your friends</h2>
        {o.friends.length === 0 ? <p className="empty">No friends yet. Search for someone you train with.</p> : (
          <ul className="m-list">{o.friends.map((f) => (<li key={f.friendshipId} className="m-item"><div><Link className="t" href={`/member/friends/${f.personId}`}>{f.name}</Link><div className="mute">Level {f.level}</div></div></li>))}</ul>)}
        {o.outgoing.length > 0 && (<><h3 style={{ marginTop: 18 }}>Waiting for a reply</h3>
          <ul className="m-list">{o.outgoing.map((f) => (<li key={f.friendshipId} className="m-item"><span>{f.name}</span><button className="ghost small" onClick={() => run(() => api(`/me/friends/requests/${f.friendshipId}`, "DELETE"))}>Cancel</button></li>))}</ul></>)}
      </div>
      <div className="card"><h2>Find members</h2>
        <form onSubmit={search} className="m-find"><label htmlFor="fq" className="sr">Name</label><input id="fq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" autoComplete="off" /><button disabled={q.trim().length < 2}>Search</button></form>
        <p className="mute">Members who keep their profile private don't show up here.</p>
        {hits && (hits.length === 0 ? <p className="empty">No one found with that name.</p> : (
          <ul className="m-list">{hits.map((h) => (<li key={h.personId} className="m-item"><div><div className="t">{h.name}</div><div className="mute">Level {h.level}</div></div>
            {h.relation === "friends" ? <span className="pill">Friends</span> : h.relation === "requested" ? <span className="pill off">Requested</span>
              : <button className="small" onClick={() => add(h)}>{h.relation === "incoming" ? "Accept" : "Add"}</button>}</li>))}</ul>))}
      </div>
    </div>
  </>);
}
