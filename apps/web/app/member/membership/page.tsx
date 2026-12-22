"use client";
import { useEffect, useState } from "react";
import { api, errText, money } from "../../../lib/api";
import { SERVICES } from "../../../components/landing/content";
import { fmtDate, Membership, STATUS_TEXT } from "../../../lib/member";

interface Studio { name: string; phone: string; address: string }
const METHOD: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_card: "Credit card", debit_card: "Debit card", bank: "Bank transfer", other: "Other" };

export default function MembershipPage() {
  const [subs, setSubs] = useState<Membership[] | null>(null);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [note, setNote] = useState(""); const [err, setErr] = useState("");
  useEffect(() => {
    Promise.all([api("/me/memberships"), api("/me/studio")]).then(([s, st]) => { setSubs(s); setStudio(st); }).catch((e) => setErr(errText(e)));
  }, []);
  const resend = async (id: string) => { setNote(""); setErr(""); try { await api(`/me/payments/${id}/resend`, "POST"); setNote("Receipt sent to your email."); } catch (e) { setErr(errText(e)); } };
  if (!subs) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>Membership</h1></div>
    {err && <p className="err">{err}</p>}{note && <p className="ok">{note}</p>}
    <div className="card">
      <h2>Your memberships</h2>
      {subs.length === 0 && <p className="empty">You don't have a membership yet. You can start one at the front desk.</p>}
      {subs.map((m) => (
        <div className="m-plan" key={m.id}>
          <h3>{m.name} <span className={"pill" + (m.status === "active" ? "" : m.status === "pending" || m.status === "paused" ? " flag" : " off")}>{STATUS_TEXT[m.status]}</span></h3>
          <p className="mute">{fmtDate(m.startDate)}{m.endDate ? ` to ${fmtDate(m.endDate)}` : ""}{m.sessionsTotal != null ? ` · ${m.sessionsLeft} of ${m.sessionsTotal} sessions left` : ""}{m.trainer ? ` · trainer ${m.trainer}` : ""}</p>
          {!m.complimentary && m.status !== "cancelled" && <p>Paid {money(m.paidPaise)} of {money(m.pricePaise)}{m.balanceDuePaise > 0 && <> · <strong>{money(m.balanceDuePaise)} due at the front desk</strong></>}</p>}
          {m.complimentary && <p className="mute">Complimentary</p>}
          {m.payments.filter((p) => p.status === "recorded").length > 0 && (
            <ul className="m-list">
              {m.payments.filter((p) => p.status === "recorded").map((p) => (
                <li key={p.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span className="t">{fmtDate(p.receivedAt)} · {METHOD[p.method] ?? p.method}</span><span className="num t">{money(p.amountPaise)}</span></div>
                  <div className="mute">Receipt {p.invoiceNumber}{p.refundedPaise > 0 && ` · ${money(p.refundedPaise)} refunded`}</div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4 }}><a href={`/api/me/payments/${p.id}/invoice.pdf`} target="_blank" rel="noreferrer">View PDF</a><button className="ghost small" onClick={() => resend(p.id)}>Email me</button></div>
                </li>))}
            </ul>)}
        </div>))}
    </div>
    <div className="card edge-court">
      <h2>What we offer</h2>
      <p>To join or renew, contact the front desk{studio?.phone ? <> on <strong>{studio.phone}</strong></> : ""}. Payments are made in person.</p>
      <ul className="m-list">{SERVICES.map((x) => (<li key={x.name}><div className="t">{x.name}</div><div className="mute">{x.text}</div></li>))}</ul>
    </div>
  </>);
}
