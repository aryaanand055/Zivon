"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "../../lib/api";
import { TableSkel } from "../../components/skeleton";

interface Client { subscriptionId: string; personId: string; name: string; memberCode: string | null; packageName: string; status: string; endDate: string | null; sessionsTotal: number | null; sessionsUsed: number; sessionsLeft: number | null }

export default function TrainerToday() {
  const [rows, setRows] = useState<Client[] | null>(null);
  const [msg, setMsg] = useState(""); const [error, setError] = useState("");
  const load = useCallback(() => api<Client[]>("/dashboard/trainer").then(setRows).catch((e) => setError(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const deduct = async (c: Client) => {
    setMsg(""); setError("");
    try { await api(`/attendance/subscriptions/${c.subscriptionId}/use-session`, "POST"); setMsg(`Session used for ${c.name}.`); load(); } catch (e) { setError(errText(e)); }
  };
  return (<>
    <div className="page-head"><h1>Your clients</h1>
      <span className="head-acts"><Link href="/staff/payments/new"><button>Add receipt</button></Link><Link href="/staff/members/new"><button className="ghost">Register client</button></Link></span></div>
    {msg && <p className="ok">{msg}</p>}{error && <p className="err">{error}</p>}
    <section className="card">
      {!rows ? <TableSkel head={["Client", "Package", "Sessions left", "Ends", ""]} rows={4} /> : rows.length === 0 ? <p className="empty">No clients assigned to you yet. Pick yourself as the trainer when you sell a training package.</p> : (
        <table><thead><tr><th>Client</th><th>Package</th><th>Sessions left</th><th>Ends</th><th /></tr></thead><tbody>
          {rows.map((c) => (<tr key={c.subscriptionId}>
            <td><Link href={`/staff/members/${c.personId}`}>{c.name}</Link><div className="mute">{c.memberCode}</div></td>
            <td>{c.packageName}{c.status !== "active" && <> <span className="pill off">{c.status}</span></>}</td>
            <td className="num">{c.sessionsLeft == null ? "Unlimited" : `${c.sessionsLeft} of ${c.sessionsTotal}`}</td>
            <td className="num">{c.endDate ? c.endDate.slice(0, 10) : ""}</td>
            <td>{c.sessionsTotal != null && c.status === "active" && <button className="ghost small" onClick={() => deduct(c)}>Use a session</button>}</td></tr>))}
        </tbody></table>)}
    </section></>);
}
