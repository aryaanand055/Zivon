"use client";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";
import { PageSkel, TableSkel } from "../../../components/skeleton";

interface A { id: string; title: string; body: string; publishFrom: string; publishTo: string | null }
const live = (a: A) => new Date(a.publishFrom) <= new Date() && (!a.publishTo || new Date(a.publishTo) > new Date());

export default function Announcements() {
  const [list, setList] = useState<A[] | null>(null);
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = () => api("/announcements").then(setList).catch((e) => setErr(errText(e)));
  useEffect(() => { load(); }, []);
  const post = async () => {
    setErr(""); setMsg("");
    try {
      await api("/announcements", "POST", { title, body, ...(from ? { publishFrom: new Date(from).toISOString() } : {}), ...(to ? { publishTo: new Date(to).toISOString() } : {}) });
      setTitle(""); setBody(""); setFrom(""); setTo(""); setMsg("Published. Every active member gets an alert and, unless they opted out, an email."); load();
    } catch (e) { setErr(errText(e)); }
  };
  const end = async (id: string) => { try { await api(`/announcements/${id}`, "DELETE"); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Announcements</h1></div>
    {err && <p className="err">{err}</p>}
    <div className="floor-grid">
      <div className="card">
        <h2>All announcements</h2>
        {list === null ? <TableSkel head={["Title", "Shown", ""]} rows={4} /> : list.length === 0 ? <p className="empty">No announcements yet.</p> : (
          <table><thead><tr><th>Title</th><th>Shown</th><th /></tr></thead><tbody>
            {list.map((a) => (<tr key={a.id}><td><strong>{a.title}</strong><div className="mute">{a.body}</div></td>
              <td>{fmtDate(a.publishFrom)}{a.publishTo ? ` to ${fmtDate(a.publishTo)}` : ""}<div><span className={"pill" + (live(a) ? "" : " off")}>{live(a) ? "Live" : new Date(a.publishFrom) > new Date() ? "Scheduled" : "Ended"}</span></div></td>
              <td>{live(a) && <button className="ghost small" onClick={() => end(a.id)}>End now</button>}</td></tr>))}
          </tbody></table>)}
      </div>
      <div className="card">
        <h2>New announcement</h2>
        <label htmlFor="at">Title</label><input id="at" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        <label htmlFor="ab">Message</label><textarea id="ab" rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        <label htmlFor="af">Show from (optional)</label><input id="af" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label htmlFor="ato">Show until (optional)</label><input id="ato" type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
        <div style={{ marginTop: 16 }}><button onClick={post} disabled={title.trim().length < 2 || body.trim().length < 2}>Publish</button></div>
        {msg && <p className="ok">{msg}</p>}
      </div>
    </div>
  </>);
}
