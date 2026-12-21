"use client";
import { useEffect, useState } from "react";
import { api, errText, money } from "../../../lib/api";
import { fmtDate, Membership, STATUS_TEXT } from "../../../lib/member";

interface Pkg { id: string; name: string; pricePaise: number; durationDays: number | null; sessionCount: number | null; benefits: string | null; category: string }
interface Studio { name: string; phone: string; address: string }
const METHOD: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_card: "Credit card", debit_card: "Debit card", bank: "Bank transfer", other: "Other" };

export default function MembershipPage() {
  const [subs, setSubs] = useState<Membership[] | null>(null);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [note, setNote] = useState(""); const [err, setErr] = useState("");
  useEffect(() => {
    Promise.all([api("/me/memberships"), api("/packages"), api("/me/studio")]).then(([s, p, st]) => { setSubs(s); setPkgs(p); setStudio(st); }).catch((e) => setErr(errText(e)));
  }, []);
  const resend = async (id: string) => { setNote(""); setErr(""); try { await api(`/me/payments/${id}/resend`, "POST"); setNote("Receipt sent to your email."); } catch (e) { setErr(errText(e)); } };
  if (!subs) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>Membership</h1></div>
    {err && <p className="err">{err}</p>}{note && <p className="ok">{note}</p>}
    <div className="card">
      <h2>Your memberships</h2>
      {subs.length === 0 && <p className="empty">You don't have a membership yet. The plans below can be started at the front desk.</p>}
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
      <h2>Plans at the studio</h2>
      <p>To buy or renew a plan, contact the front desk{studio?.phone ? <> on <strong>{studio.phone}</strong></> : ""}. Payments are made in person.</p>
      {pkgs.length === 0 ? <p className="empty">No plans are listed right now.</p> : (
        <table><thead><tr><th>Plan</th><th>What you get</th><th style={{ textAlign: "right" }}>Price</th></tr></thead><tbody>
          {pkgs.map((p) => (<tr key={p.id}><td><strong>{p.name}</strong></td>
            <td>{[p.durationDays && `${p.durationDays} days`, p.sessionCount && `${p.sessionCount} sessions`].filter(Boolean).join(", ")}{p.benefits && <div className="mute">{p.benefits}</div>}</td>
            <td className="num" style={{ textAlign: "right" }}>{money(p.pricePaise)}<div className="mute">GST included</div></td></tr>))}
        </tbody></table>)}
    </div>
  </>);
}
