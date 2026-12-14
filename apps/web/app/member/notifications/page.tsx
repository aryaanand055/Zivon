"use client";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";

interface N { id: string; type: string; title: string; body: string | null; createdAt: string; readAt: string | null }
interface Pref { type: string; label: string; emailEnabled: boolean }

export default function Alerts() {
  const [items, setItems] = useState<N[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [prefs, setPrefs] = useState<Pref[]>([]);
  const [err, setErr] = useState("");
  const load = () => Promise.all([api("/me/notifications"), api("/me/notification-prefs")]).then(([n, p]) => { setItems(n.items); setUnread(n.unread); setPrefs(p); }).catch((e) => setErr(errText(e)));
  useEffect(() => { load(); }, []);
  const readAll = async () => { await api("/me/notifications/read", "POST", {}); load(); };
  const toggle = async (p: Pref) => { try { setPrefs(await api("/me/notification-prefs", "PUT", { type: p.type, emailEnabled: !p.emailEnabled })); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Alerts</h1>{unread > 0 && <button className="ghost small" onClick={readAll}>Mark all as read</button>}</div>
    {err && <p className="err">{err}</p>}
    <div className="m-split">
      <div className="card">
        {!items ? <p className="mute">Loading…</p> : items.length === 0 ? <p className="empty">No alerts yet. Payments, renewals and studio news show up here.</p> : (
          <ul className="m-list">{items.map((n) => (
            <li key={n.id} className={n.readAt ? "" : "unread"}><div className="t">{n.title}</div>{n.body && <div>{n.body}</div>}<div className="mute">{fmtDate(n.createdAt)}</div></li>))}</ul>)}
      </div>
      <div className="card">
        <h2>Email me about</h2>
        {prefs.map((p) => (<div className="m-toggle" key={p.type}><label htmlFor={"p-" + p.type}>{p.label}</label>
          <input id={"p-" + p.type} type="checkbox" checked={p.emailEnabled} onChange={() => toggle(p)} /></div>))}
        <p className="mute">Alerts always appear here. These switches only control email.</p>
      </div>
    </div>
  </>);
}
