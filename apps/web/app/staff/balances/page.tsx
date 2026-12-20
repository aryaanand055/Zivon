"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText, money } from "../../../lib/api";
import { TableSkel } from "../../../components/skeleton";
import { Pick } from "../../../components/inputs";

interface Due { subscriptionId: string; personId: string; name: string; packageName: string; duePaise: number; status: string; activeNow: boolean }
interface Off { subscriptionId: string; personId: string; name: string; packageName: string; amountPaise: number; at: string; reason: string | null }
interface Data { count: number; totalPaise: number; activeCount: number; activePaise: number; rows: Due[]; writtenOff: Off[] }
const STATUS: Record<string, string> = { active: "Active", paused: "Paused", scheduled: "Starts later", pending: "Not started", expired: "Ended", exhausted: "Sessions used up" };

export default function Balances() {
  const [d, setD] = useState<Data | null>(null);
  const [view, setView] = useState("active");
  const [error, setError] = useState("");
  const [off, setOff] = useState<{ id: string; name: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => { setError(""); setD(null); api<Data>("/dashboard/balances").then(setD).catch((e) => setError(/Cannot (GET|POST)/.test(errText(e)) ? "This page needs a newer version of the server, which is still being updated. Try again in a few minutes." : errText(e))); };
  useEffect(load, []);
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(""); try { await fn(); setOff(null); load(); } catch (e) { setError(errText(e)); } finally { setBusy(false); } };
  const rows = d ? (view === "active" ? d.rows.filter((r) => r.activeNow) : view === "all" ? d.rows : []) : [];
  const summary = !d ? "Loading…" : view === "off"
    ? `${d.writtenOff.length} written off, ${money(d.writtenOff.reduce((t, r) => t + r.amountPaise, 0))} in total.`
    : view === "active" ? `${d.activeCount} unpaid and still active, ${money(d.activePaise)} in total. Largest first.`
    : `${d.count} unpaid in total, ${money(d.totalPaise)}. Largest first.`;
  return (<>
    <div className="page-head"><h1>Unpaid balances</h1></div>
    {error && <p className="err">{error} <button className="ghost" onClick={load}>Try again</button></p>}
    <Pick aria-label="Which balances" value={view} onChange={(e) => { setView(e.target.value); setOff(null); }}>
      <option value="active">Unpaid and active{d ? ` (${d.activeCount})` : ""}</option>
      <option value="all">All unpaid{d ? ` (${d.count})` : ""}</option>
      <option value="off">Written off{d ? ` (${d.writtenOff.length})` : ""}</option>
    </Pick>
    {!error && <p className="mute" style={{ marginTop: 12 }}>{summary}</p>}
    {error ? null : d === null ? <TableSkel head={["Member", "Package", "Status", "Due"]} rows={8} />
      : view === "off" ? (d.writtenOff.length === 0 ? <p className="empty">Nothing has been written off.</p> : (
        <table><thead><tr><th>Member</th><th>Package</th><th>Reason</th><th className="amt">Written off</th><th /></tr></thead><tbody>
          {d.writtenOff.map((b) => (<tr key={b.subscriptionId}><td><Link href={`/staff/members/${b.personId}`}>{b.name}</Link></td><td>{b.packageName}</td><td className="mute">{b.reason ?? ""}</td><td className="amt num">{money(b.amountPaise)}</td>
            <td><button className="ghost small" disabled={busy} onClick={() => act(() => api(`/subscriptions/${b.subscriptionId}/undo-write-off`, "POST"))}>Undo</button></td></tr>))}
        </tbody></table>))
      : rows.length === 0 ? <p className="empty">{view === "active" ? "No active member has an unpaid balance." : "Everything is paid up."}</p> : (
        <table><thead><tr><th>Member</th><th>Package</th><th>Membership</th><th className="amt">Due</th><th /></tr></thead><tbody>
          {rows.map((b) => (<tr key={b.subscriptionId}><td><Link href={`/staff/members/${b.personId}`}>{b.name}</Link></td><td>{b.packageName}</td><td><span className={"pill" + (b.activeNow ? "" : " off")}>{STATUS[b.status] ?? b.status}</span></td><td className="amt num">{money(b.duePaise)}</td>
            <td style={{ whiteSpace: "nowrap" }}>{off?.id === b.subscriptionId
              ? <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><input aria-label={`Why write off ${b.name}'s balance`} autoFocus placeholder="Reason, e.g. left the city" value={off.reason} style={{ width: 220 }} onChange={(e) => setOff({ ...off, reason: e.target.value })} />
                <button className="small" disabled={busy || off.reason.trim().length < 3} onClick={() => act(() => api(`/subscriptions/${b.subscriptionId}/write-off`, "POST", { reason: off.reason }))}>Write off {money(b.duePaise)}</button>
                <button className="ghost small" onClick={() => setOff(null)}>Cancel</button></span>
              : <button className="ghost small" onClick={() => setOff({ id: b.subscriptionId, name: b.name, reason: "" })}>Write off</button>}</td></tr>))}
        </tbody></table>)}
    <p className="mute" style={{ marginTop: 18 }}>Writing off means the studio will not collect this amount. It leaves the unpaid totals and reports, the receipts stay as they are, and you can undo it.</p>
  </>);
}
