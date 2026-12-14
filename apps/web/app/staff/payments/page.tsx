"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText, money } from "../../../lib/api";

interface Pay { id: string; amountPaise: number; method: string; reference: string | null; receivedAt: string; status: string; invoice: { invoiceNumber: string } | null;
  subscription: { packageName: string; person: { id: string; fullName: string; member: { memberCode: string } | null } } }

export default function Payments() {
  const [rows, setRows] = useState<Pay[]>([]);
  const [f, setF] = useState({ from: "", to: "", method: "", status: "" });
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    api<Pay[]>(`/payments?${qs}`).then(setRows).catch((e) => setMsg(errText(e)));
  }, [f]);
  useEffect(() => { load(); }, [load]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (<div className="card"><h1>Payments and invoices</h1>
    <div className="row"><div><label>From</label><input type="date" value={f.from} onChange={set("from")} /></div><div><label>To</label><input type="date" value={f.to} onChange={set("to")} /></div>
      <div><label>Method</label><select value={f.method} onChange={set("method")}><option value="">All</option>{["cash", "upi", "card", "bank", "other"].map((m) => <option key={m}>{m}</option>)}</select></div>
      <div><label>Status</label><select value={f.status} onChange={set("status")}><option value="">All</option><option>recorded</option><option>voided</option></select></div></div>
    {msg && <p className="ok">{msg}</p>}
    <table style={{ marginTop: 12 }}><thead><tr><th>Invoice</th><th>Date</th><th>Member</th><th>Item</th><th>Amount</th><th>Method</th><th /></tr></thead><tbody>
      {rows.map((p) => (<tr key={p.id}>
        <td>{p.invoice?.invoiceNumber}{p.status === "voided" && <> <span className="pill off">void</span></>}</td>
        <td>{p.receivedAt.slice(0, 10)}</td>
        <td><Link href={`/staff/members/${p.subscription.person.id}`}>{p.subscription.person.fullName}</Link></td>
        <td>{p.subscription.packageName}</td><td>{money(p.amountPaise)}</td><td>{p.method}</td>
        <td><a href={`/api/payments/${p.id}/invoice.pdf`} target="_blank">PDF</a>{" "}
          <button className="ghost" onClick={async () => { try { await api(`/payments/${p.id}/resend`, "POST"); setMsg("Invoice email queued"); } catch (e) { setMsg(errText(e)); } }}>Resend</button></td></tr>))}
    </tbody></table>
    {rows.length === 0 && <p className="mute">No payments found.</p>}
  </div>);
}
