"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText, rupees } from "../../../lib/api";
import { fmtDay } from "../../../lib/member";

interface Row { id: string; kind: "merch" | "store"; label: string; title: string; status: string; coins: number; paidPaise: number; at: string; cancelReason: string | null; paymentId: string | null }
const STATUS: Record<string, { text: string; cls: string }> = {
  created: { text: "Order placed", cls: "pill off" }, preparing: { text: "Being prepared", cls: "pill off" }, ready: { text: "Ready to collect", cls: "pill flag" },
  collected: { text: "Collected", cls: "pill" }, cancelled: { text: "Cancelled", cls: "pill bad" },
};

export default function Orders() {
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState("");
  useEffect(() => { api("/me/orders").then(setRows).catch((e) => setErr(errText(e))); }, []);
  if (!rows) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>My orders</h1><Link href="/member/merch">Browse merchandise</Link></div>
    {rows.length === 0 ? <p className="empty">No orders yet. Redeem coins for merchandise or buy digital items in the store.</p> : (
      <div className="card"><ul className="m-list">
        {rows.map((r) => { const st = STATUS[r.status] ?? STATUS.created; return (
          <li key={r.kind + r.id} className="m-item">
            <div><div className="t">{r.title}</div><div className="mute">{r.kind === "merch" ? `Order ${r.label}` : "Digital store"} · {fmtDay(r.at)}{r.cancelReason ? ` · ${r.cancelReason}` : ""}</div></div>
            <div style={{ textAlign: "right" }}>
              <span className={st.cls}>{r.kind === "store" ? "In wardrobe" : st.text}</span>
              <div className="num mute">{r.coins ? `${r.coins} coins` : r.paidPaise ? rupees(r.paidPaise) : ""}{r.status === "cancelled" && r.coins ? " returned" : ""}</div>
              {r.paymentId && <a href={`/api/me/payments/${r.paymentId}/invoice.pdf`} target="_blank" rel="noreferrer">Receipt</a>}
            </div>
          </li>); })}
      </ul></div>)}
    <p className="mute">Collect ready orders at the front desk. Cancellations are handled by staff and coins are returned automatically.</p>
  </>);
}
