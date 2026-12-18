"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { TableSkel } from "../../../components/skeleton";

interface Row { id: string; fullName: string; memberCode: string; phone: string; status: string; email?: string }

export default function Members() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    setRows(null);
    const t = setTimeout(() => api<Row[]>(`/people?q=${encodeURIComponent(q)}`).then(setRows).catch(() => setRows([])), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <>
      <div className="page-head"><h1>Members</h1><Link href="/staff/members/new"><button>Register client</button></Link></div>
      <div className="filters"><div><label htmlFor="mq">Find a member</label><input id="mq" placeholder="Name, phone, email or member ID" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      {rows === null ? <TableSkel head={["Member ID", "Name", "Phone", "Status"]} rows={9} /> : (<>
        <table><thead><tr><th>Member ID</th><th>Name</th><th>Phone</th><th>Status</th></tr></thead><tbody>
          {rows.map((r) => (<tr key={r.id}>
            <td className="inv">{r.memberCode}</td>
            <td><Link href={`/staff/members/${r.id}`}>{r.fullName}</Link></td>
            <td className="num">{r.phone}</td><td><span className={"pill" + (r.status === "active" ? "" : " off")}>{r.status}</span></td></tr>))}
        </tbody></table>
        {rows.length === 0 && <p className="empty">No members found.</p>}</>)}
    </>
  );
}
