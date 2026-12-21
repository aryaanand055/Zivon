"use client";
import { methodLabel } from "../../../lib/method";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errText, money } from "../../../lib/api";
import { NumSkel, TableSkel } from "../../../components/skeleton";
import { Pick } from "../../../components/inputs";

interface Pay { id: string; amountPaise: number; method: string; reference: string | null; receivedAt: string; status: string; invoice: { invoiceNumber: string } | null;
  subscription: { packageName: string; person: { id: string; fullName: string; member: { memberCode: string } | null } } }
const blank = { from: "", to: "", method: "", status: "" };

export default function Payments() {
  const [rows, setRows] = useState<Pay[] | null>(null);
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    setRows(null);
    api<Pay[]>(`/payments?${qs}`).then(setRows).catch((e) => { setRows([]); setErr(errText(e)); });
  }, [f]);
  useEffect(() => { load(); }, [load]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const sum = useMemo(() => {
    const ok = (rows ?? []).filter((p) => p.status !== "voided");
    return { count: ok.length, total: ok.reduce((s, p) => s + p.amountPaise, 0), voided: (rows ?? []).length - ok.length };
  }, [rows]);
  return (<>
    <div className="page-head"><h1>Payments and invoices</h1><Link href="/staff/payments/new"><button>Record payment</button></Link></div>
    <div className="filters" role="search" aria-label="Filter payments">
      <div><label htmlFor="pf">From</label><input id="pf" type="date" value={f.from} onChange={set("from")} /></div>
      <div><label htmlFor="pt">To</label><input id="pt" type="date" value={f.to} onChange={set("to")} /></div>
      <div><label htmlFor="pm">Method</label><Pick id="pm" value={f.method} onChange={set("method")}><option value="">All</option>{["cash", "upi", "credit_card", "debit_card", "card", "bank", "other"].map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}</Pick></div>
      <div><label htmlFor="ps">Status</label><Pick id="ps" value={f.status} onChange={set("status")}><option value="">All</option><option>recorded</option><option>voided</option></Pick></div>
      <div className="fit"><button type="button" className="link" onClick={() => setF(blank)} disabled={!Object.values(f).some(Boolean)}>Clear</button></div>
    </div>
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    <div className="sum"><div><b>{rows === null ? <NumSkel chars="₹41,000" size={28} /> : money(sum.total)}</b><span>Received</span></div><div><b>{rows === null ? <NumSkel chars="48" size={28} /> : sum.count}</b><span>Payments</span></div>{rows !== null && sum.voided > 0 && <div><b>{sum.voided}</b><span>Voided</span></div>}</div>
    {rows === null ? <TableSkel head={["Invoice", "Date", "Member", "Item", "Amount", "Method", ""]} rows={8} /> : (<>
      <table><thead><tr><th>Invoice</th><th>Date</th><th>Member</th><th>Item</th><th className="amt">Amount</th><th>Method</th><th /></tr></thead><tbody>
        {rows.map((p) => (<tr key={p.id} style={p.status === "voided" ? { opacity: .55 } : undefined}>
          <td className="inv">{p.invoice?.invoiceNumber}{p.status === "voided" && <> <span className="pill off">void</span></>}</td>
          <td className="num">{p.receivedAt.slice(0, 10)}</td>
          <td><Link href={`/staff/members/${p.subscription.person.id}`}>{p.subscription.person.fullName}</Link></td>
          <td>{p.subscription.packageName}</td><td className="amt">{money(p.amountPaise)}</td><td>{methodLabel(p.method)}</td>
          <td><div className="acts"><a href={`/api/payments/${p.id}/invoice.pdf`} target="_blank">PDF</a>
            <button className="link" onClick={async () => { setErr(""); try { await api(`/payments/${p.id}/resend`, "POST"); setMsg("Invoice email queued"); } catch (e) { setErr(errText(e)); } }}>Resend</button></div></td></tr>))}
      </tbody></table>
      {rows.length === 0 && <p className="empty">No payments found.</p>}</>)}
  </>);
}
