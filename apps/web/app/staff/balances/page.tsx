"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText, money } from "../../../lib/api";
import { TableSkel } from "../../../components/skeleton";

interface Due { subscriptionId: string; personId: string; name: string; packageName: string; duePaise: number }

export default function Balances() {
  const [d, setD] = useState<{ count: number; totalPaise: number; rows: Due[] } | null>(null);
  const [error, setError] = useState("");
  const load = () => { setError(""); setD(null); api<{ count: number; totalPaise: number; rows: Due[] }>("/dashboard/balances").then(setD).catch((e) => setError(/Cannot (GET|POST)/.test(errText(e)) ? "This page needs a newer version of the server, which is still updating. Try again in a few minutes." : errText(e))); };
  useEffect(load, []);
  return (<>
    <div className="page-head"><h1>Unpaid balances</h1></div>
    {error && <p className="err">{error} <button className="ghost" onClick={load}>Try again</button></p>}
    {!error && <p className="mute">{d ? `${d.count} unpaid ${d.count === 1 ? "balance" : "balances"}, ${money(d.totalPaise)} in total. Largest first.` : "Loading…"}</p>}
    {error ? null : d === null ? <TableSkel head={["Member", "Package", "Due"]} rows={8} /> : d.rows.length === 0 ? <p className="empty">Everything is paid up.</p> : (
      <table><thead><tr><th>Member</th><th>Package</th><th className="amt">Due</th></tr></thead><tbody>
        {d.rows.map((b) => (<tr key={b.subscriptionId}><td><Link href={`/staff/members/${b.personId}`}>{b.name}</Link></td><td>{b.packageName}</td><td className="amt num">{money(b.duePaise)}</td></tr>))}
      </tbody></table>)}
  </>);
}
