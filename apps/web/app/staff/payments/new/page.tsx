"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText, money, rupeesToPaise } from "../../../../lib/api";
import { Bar } from "../../../../components/skeleton";

interface Hit { id: string; fullName: string; memberCode: string | null; phone: string; status: string }
interface Sub { id: string; packageName: string; status: string; startDate: string; endDate: string | null; priceFinalPaise: number; paidPaise: number; balanceDuePaise: number }
const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["bank", "Bank"]] as const;
const todayStr = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Record a payment against a membership that still has a balance: find the person, pick the membership, enter the amount. */
export default function RecordPayment() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [who, setWho] = useState<Hit | null>(null);
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [pick, setPick] = useState<string>("");
  const [f, setF] = useState({ amount: "", method: "cash", date: "", ref: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; invoice: string; paid: number; left: number; pkg: string } | null>(null);

  useEffect(() => {
    if (who || q.trim().length < 2) { setHits(null); return; }
    const t = setTimeout(() => api<Hit[]>(`/people?q=${encodeURIComponent(q.trim())}`).then((r) => setHits(r.slice(0, 8))).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, who]);

  const choose = (h: Hit) => { setWho(h); setHits(null); setSubs(null); setPick(""); setError("");
    api<Sub[]>(`/subscriptions?personId=${h.id}`).then((r) => { const open = r.filter((s) => s.balanceDuePaise > 0); setSubs(open); if (open.length === 1) selectSub(open[0]); }).catch((e) => { setSubs([]); setError(errText(e)); }); };
  const selectSub = (s: Sub) => { setPick(s.id); setF((x) => ({ ...x, amount: String(s.balanceDuePaise / 100) })); };
  const sub = subs?.find((s) => s.id === pick);
  const paise = rupeesToPaise(f.amount);
  const bad = !sub ? "" : !(paise > 0) ? "Enter an amount" : paise > sub.balanceDuePaise ? `More than the balance (${money(sub.balanceDuePaise)})` : "";

  async function save() {
    if (!sub || bad) return; setBusy(true); setError("");
    try {
      const r = await api<{ payment: { id: string }; invoice: { invoiceNumber: string }; balanceDuePaise: number }>("/payments", "POST", { subscriptionId: sub.id, amountPaise: paise, method: f.method, reference: f.ref || undefined,
        receivedAt: f.date ? new Date(`${f.date}T12:00:00+05:30`).toISOString() : undefined });
      setDone({ id: r.payment.id, invoice: r.invoice.invoiceNumber, paid: paise, left: r.balanceDuePaise, pkg: sub.packageName });
    } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  }
  const again = () => { setDone(null); if (who) choose(who); };

  if (done) return (<div className="reg"><div className="page-head"><h1>Payment recorded</h1></div>
    <p><strong>{money(done.paid)}</strong> received from <strong>{who?.fullName}</strong> for {done.pkg}. Receipt <strong>{done.invoice}</strong>.</p>
    <p>{done.left > 0 ? <>{money(done.left)} is still due on this membership.</> : <>This membership is fully paid.</>}</p>
    <p><a href={`/api/payments/${done.id}/invoice.pdf`} target="_blank"><button>Open receipt</button></a>{" "}<button className="ghost" onClick={again}>Record another</button>{" "}
      <button className="ghost" onClick={() => { setDone(null); setWho(null); setQ(""); setSubs(null); setPick(""); }}>Another member</button></p></div>);

  return (<div className="reg">
    <div className="page-head"><h1>Record payment</h1><Link className="seeall" href="/staff/payments">← All payments</Link></div>
    <section className="reg-sec"><h2>Member</h2>
      {!who ? (<>
        <div className="rf" style={{ width: 320 }}><label htmlFor="who">Member ID, name, phone or email</label><input id="who" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoFocus /></div>
        {hits && hits.length === 0 && <p className="mute" style={{ marginTop: 10 }}>No member matches that.</p>}
        {hits && hits.length > 0 && <ul className="roster" style={{ maxWidth: 520, marginTop: 8 }}>{hits.map((h) => (<li key={h.id}><button type="button" className="rowbtn" onClick={() => choose(h)}>
          <span className="name">{h.fullName}</span><span className="code">{h.memberCode ?? ""}</span><span className="since">{h.phone}</span></button></li>))}</ul>}
      </>) : (<p style={{ margin: 0 }}><strong>{who.fullName}</strong> <span className="code">{who.memberCode}</span> <span className="mute">{who.phone}</span>{" "}
        <button className="ghost" onClick={() => { setWho(null); setQ(""); setSubs(null); setPick(""); }}>Change</button></p>)}
    </section>

    {who && <section className="reg-sec"><h2>Unpaid memberships</h2>
      {!subs ? <Bar w={260} h={20} /> : subs.length === 0 ? <p className="mute">Nothing is due for {who.fullName}. Every membership is paid up.</p> : (
        <ul className="roster" style={{ maxWidth: 620 }}>{subs.map((s) => (<li key={s.id}><label className="pickrow"><input type="radio" name="sub" checked={pick === s.id} onChange={() => selectSub(s)} />
          <span className="name">{s.packageName}<div className="mute">{s.startDate.slice(0, 10)}{s.endDate ? ` to ${s.endDate.slice(0, 10)}` : ""} · {s.status}</div></span>
          <span className="since num">{money(s.paidPaise)} of {money(s.priceFinalPaise)}</span><span className="num due">{money(s.balanceDuePaise)} due</span></label></li>))}</ul>)}
    </section>}

    {sub && <section className="reg-sec"><h2>Payment</h2>
      <div className="rgrid">
        <div className="rf" style={{ width: 120 }}><label>Amount (₹)</label><input type="number" min="0" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          {bad ? <small className="msg">{bad}</small> : <small className="hint">{paise < sub.balanceDuePaise ? `${money(sub.balanceDuePaise - paise)} will stay due` : "Clears the balance"}</small>}</div>
        <div className="rf"><label>Mode</label><div className="seg" role="radiogroup" aria-label="Payment mode">{METHODS.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={f.method === v} className={f.method === v ? "on" : ""} onClick={() => setF({ ...f, method: v })}>{l}</button>))}</div></div>
        <div className="rf" style={{ width: 140 }}><label>Paid on</label><input type="date" max={todayStr()} value={f.date || todayStr()} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        {f.method !== "cash" && <div className="rf" style={{ width: 150 }}><label>Reference</label><input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} placeholder="Txn or last 4" /></div>}
      </div>
      {error && <p className="err" style={{ marginTop: 10 }}>{error}</p>}
      <p style={{ marginTop: 16 }}><button disabled={!!bad || busy} onClick={save}>{busy ? "Recording…" : "Record payment"}</button></p>
    </section>}
    {error && !sub && <p className="err">{error}</p>}
  </div>);
}
