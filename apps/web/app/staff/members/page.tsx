"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { TableSkel } from "../../../components/skeleton";
import { Note, SearchBar } from "../../../components/search";

interface Row { id: string; fullName: string; memberCode: string; phone: string; status: string; active: string[]; email?: string; note?: string | null }

export default function Members() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    // Earlier results stay on screen while typing, and a slow earlier answer never replaces a newer one.
    let live = true;
    const t = setTimeout(() => api<Row[]>(`/people?q=${encodeURIComponent(q)}`).then((r) => { if (live) setRows(r); }).catch(() => { if (live) setRows([]); }), q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <>
      <div className="page-head"><h1>Members</h1><Link href="/staff/members/new"><button>Register client</button></Link></div>
      <div className="filters"><SearchBar id="mq" label="Find a member" placeholder="Search by name, phone, email or member ID" value={q} onChange={setQ} /></div>
      {rows === null ? <TableSkel head={["Member ID", "Name", "Phone", "Memberships"]} rows={9} /> : (<>
        <table className="members"><thead><tr><th>Member ID</th><th>Name</th><th>Phone</th><th>Memberships</th></tr></thead><tbody>
          {rows.map((r) => (<tr key={r.id} className="rowlink" tabIndex={0} onClick={() => router.push(`/staff/members/${r.id}`)}
            onKeyDown={(e) => { if (e.key === "Enter") router.push(`/staff/members/${r.id}`); }}>
            <td className="inv">{r.memberCode}</td>
            <td className="nm"><Link href={`/staff/members/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.fullName}</Link>{q.trim() && <Note text={r.note} />}</td>
            <td className="num">{r.phone}</td>
            <td>{r.active?.length ? r.active.map((c) => <span key={c} className="code on">{c}</span>) : <span className="code off">Expired</span>}</td></tr>))}
        </tbody></table>
        {rows.length === 0 && <p className="empty">No members found.</p>}</>)}
    </>
  );
}
