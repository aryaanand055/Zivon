"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { useUser } from "../../../lib/user-context";

interface Row { id: string; fullName: string; memberCode: string; phone: string; status: string; email?: string }

export default function Members() {
  const user = useUser();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    const t = setTimeout(() => api<Row[]>(`/people?q=${encodeURIComponent(q)}`).then(setRows).catch(() => setRows([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="card">
      <h1>Members</h1>
      <div className="row"><input placeholder="Search name, phone, email or member ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <div><Link href="/staff/members/new"><button>Register client</button></Link></div></div>
      <table style={{ marginTop: 12 }}><thead><tr><th>Member ID</th><th>Name</th><th>Phone</th><th>Status</th></tr></thead><tbody>
        {rows.map((r) => (<tr key={r.id}>
          <td>{r.memberCode}</td>
          <td>{user.role === "ADMIN" ? <Link href={`/staff/members/${r.id}`}>{r.fullName}</Link> : <Link href={`/staff/members/${r.id}`}>{r.fullName}</Link>}</td>
          <td>{r.phone}</td><td><span className={"pill" + (r.status === "active" ? "" : " off")}>{r.status}</span></td></tr>))}
      </tbody></table>
      {rows.length === 0 && <p className="mute">No members found.</p>}
    </div>
  );
}
