"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errText, money, rupeesToPaise } from "../../../../lib/api";
import { useUser } from "../../../../lib/user-context";
import { fmtDate } from "../../../../lib/member";
import { Bar, NumSkel } from "../../../../components/skeleton";
import { Pick, Stepper } from "../../../../components/inputs";

interface Person { createdAt?: string; id: string; fullName: string; phone: string; email: string | null; dob: string | null; status: string; balanceDuePaise: number;
  member: { memberCode: string; deviceUserId: string | null; biometricConsentAt: string | null; guardianName: string | null; guardianContact: string | null } }
interface Sub { id: string; packageName: string; status: string; startDate: string; endDate: string | null; sessionsTotal: number | null; priceFinalPaise: number; paidPaise: number; balanceDuePaise: number; trainer: { fullName: string } | null; isComplimentary: boolean }
interface Pkg { id: string; name: string; pricePaise: number; requiresTrainer: boolean; durationDays: number | null; sessionCount: number | null }
interface Detail extends Sub { sessionsUsed: number; sessionUses: { id: string; usedOn: string; source: string }[]; trainerId: string | null; events: { id: string; action: string; reason: string | null; at: string }[];
  payments?: { id: string; amountPaise: number; method: string; status: string; reference: string | null; receivedAt: string; invoice: { invoiceNumber: string } | null; refunds: { amountPaise: number }[] }[] }

const LIVE = ["active", "pending", "scheduled", "paused"];
const ageOf = (dob: string) => { const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
const DOT: Record<string, string> = { active: "live", paused: "warn", pending: "warn", scheduled: "warn" };

function progress(s: Sub) {
  if (!s.endDate) return null;
  const a = new Date(s.startDate).getTime(), b = new Date(s.endDate).getTime(), n = Date.now();
  return b <= a ? 100 : Math.max(0, Math.min(100, Math.round(((n - a) / (b - a)) * 100)));
}

/** Biometric (device) ID: shown as text, edited only when asked. */
function BiometricId({ person, canEdit, onSaved }: { person: Person; canEdit: boolean; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(person.member.deviceUserId ?? "");
  const [err, setErr] = useState("");
  const save = async () => {
    setErr("");
    try { await api(`/people/${person.id}`, "PATCH", { deviceUserId: v.trim() || null }); setEdit(false); onSaved(); } catch (e) { setErr(errText(e)); }
  };
  if (!edit) return (<span className="bio">{person.member.deviceUserId ?? <span className="mute">Not set</span>}
    {canEdit && <button type="button" className="link" onClick={() => { setV(person.member.deviceUserId ?? ""); setEdit(true); }}>{person.member.deviceUserId ? "Change" : "Set"}</button>}</span>);
  return (<span><span className="bio"><input autoFocus aria-label="Biometric ID on the entrance device" inputMode="numeric" maxLength={20} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(false); }} />
    <button type="button" className="small" onClick={save}>Save</button><button type="button" className="link" onClick={() => setEdit(false)}>Cancel</button></span>
    {err && <span className="err" style={{ display: "block", fontSize: 13 }}>{err}</span>}</span>);
}

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const isAdmin = useUser().role === "ADMIN";
  const [p, setP] = useState<Person | null>(null);
  const [err, setErr] = useState("");
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    try { setP(await api(`/people/${id}`)); setSubs(await api(`/subscriptions?personId=${id}`)); } catch (e) { setErr(errText(e)); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (err) return <div className="card"><h1>Member</h1><p className="err">{err}</p></div>;
  if (!p || !subs) return (<div role="status" aria-label="Loading" className="pf2">
    <section className="pf2-left">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/staff/members">Members</Link><span aria-hidden="true">/</span><Bar w={110} h={12} /></nav>
      <header className="banner"><div className="mono skel round" aria-hidden="true" />
        <div className="who"><h1><Bar w={240} h={36} /></h1><Bar w={110} h={14} mt={8} /></div></header>
      <dl className="spec">{[96, 180, 70].map((w, i) => <div key={i}><dt><Bar w={60} h={12} /></dt><dd><Bar w={w} h={14} /></dd></div>)}</dl>
      <div className="stats3">{[["Age", "29"], ["Member since", "Mar 2025"], ["Active now", "1"]].map(([l, v]) => (
        <div className="stat" key={l}><span>{l}</span><b className="num"><NumSkel chars={v} size={28} /></b><Bar w={80} h={10} mt={8} /></div>))}</div>
      <div className="duebox"><div><span>Balance due</span><b className="num"><NumSkel chars="₹12,500" size={30} /></b></div></div>
    </section>
    <section className="pf2-right">
      <div className="sec-head first"><h2>Memberships</h2></div>
      <ol className="tl">{[0, 1].map((i) => (<li className={"tl-item" + (i === 0 ? " live" : "")} key={i}><i className="dot" aria-hidden="true" />
        <div className="tl-top"><h3><Bar w={`${i ? 30 : 38}%`} h={18} /></h3></div><Bar w="55%" h={12} mt={10} />{i === 0 && <Bar h={6} mt={14} />}</li>))}</ol>
    </section>
  </div>);

  const setStatus = async (status: string) => {
    const reason = window.prompt(`Reason to set this member ${status}?`); if (!reason) return;
    try { await api(`/people/${id}/status`, "POST", { status, reason }); await load(); } catch (e) { setNote(errText(e)); }
  };
  const current = subs.filter((s) => LIVE.includes(s.status));
  const activeCount = current.filter((s) => s.status === "active").length;
  const sorted = [...subs].sort((x, y) => new Date(y.startDate).getTime() - new Date(x.startDate).getTime());
  const owing = sorted.find((s) => s.balanceDuePaise > 0 && LIVE.includes(s.status)) ?? sorted.find((s) => s.balanceDuePaise > 0);
  const collect = () => { if (!owing) return; setOpen(owing.id); setTimeout(() => document.getElementById("sub-" + owing.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); };
  return (<>
    <div className="pf2">
    <section className="pf2-left" aria-label="Member dossier and summary">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/staff/members">Members</Link><span aria-hidden="true">/</span><span>{p.fullName}</span></nav>
      <header className="banner">
        <div className="mono" aria-hidden="true">{p.fullName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</div>
        <div className="who">
          <h1>{p.fullName} <span className={"pill" + (p.status === "active" ? "" : " off")} style={{ verticalAlign: "middle" }}>{p.status}</span></h1>
          <span className="mcode">{p.member.memberCode}</span>
        </div>
      </header>
      <dl className="spec">
        <div><dt>Phone</dt><dd>{p.phone}</dd></div>
        {p.email && <div><dt>Email</dt><dd>{p.email}</dd></div>}
        <div><dt>Biometric ID</dt><dd><BiometricId person={p} canEdit={isAdmin} onSaved={load} /></dd></div>
        {p.member.guardianName && <div><dt>Guardian</dt><dd>{p.member.guardianName} ({p.member.guardianContact})</dd></div>}
        {p.member.biometricConsentAt && <div><dt>Consent</dt><dd>{p.member.biometricConsentAt.slice(0, 10)}</dd></div>}
      </dl>
      <div className="stats3">
        <div className="stat"><span>Age</span><b className="num">{p.dob ? ageOf(p.dob) : "Not set"}</b><small>{p.dob ? fmtDate(p.dob) : "Add a date of birth"}</small></div>
        <div className="stat"><span>Member since</span><b className="num sm">{p.createdAt ? fmtDate(p.createdAt) : "-"}</b><small>{subs.length} {subs.length === 1 ? "plan" : "plans"} so far</small></div>
        <div className="stat"><span>Active now</span><b className="num">{activeCount}</b><small>{current.length > activeCount ? "plus upcoming or paused" : "membership" + (activeCount === 1 ? "" : "s")}</small></div>
      </div>
      <div className={"duebox" + (p.balanceDuePaise > 0 ? " owe" : "")}>
        <div><span>Balance due</span><b className="num">{money(p.balanceDuePaise)}</b><small>{p.balanceDuePaise > 0 ? "to collect" : "all paid"}</small></div>
        {p.balanceDuePaise > 0 && owing && <button type="button" onClick={collect}>Collect<span aria-hidden="true"> →</span></button>}
      </div>
      {isAdmin && <div className="pf-tools acts">
        <button type="button" className="link" onClick={async () => { if (!confirm("Reset to the default password and sign them out?")) return;
          try { const r = await api<{ defaultPassword: string }>(`/people/${id}/reset-password`, "POST"); setNote(`Password reset. New default password: ${r.defaultPassword}`); } catch (e) { setNote(errText(e)); } }}>Reset password</button>
        {p.status === "active" && <><button type="button" className="link" onClick={() => setStatus("archived")}>Archive</button><button type="button" className="link bad" onClick={() => setStatus("suspended")}>Suspend</button></>}
        {p.status !== "active" && <button type="button" className="link" onClick={() => setStatus("active")}>{p.status === "archived" ? "Restore" : "Unsuspend"}</button>}
      </div>}
      {note && <p className="ok">{note}</p>}
    </section>

    <section className="pf2-right" aria-label="Memberships and activity">
      <div className="sec-head first"><h2>Memberships <span className="count">{subs.length}</span></h2>
        {!adding && p.status !== "archived" && <button className="gold" onClick={() => setAdding(true)}>New membership</button>}</div>
      {adding && <NewMembership personId={id} onDone={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} />}
      <ol className="tl">
        {sorted.map((s) => { const pr = LIVE.includes(s.status) ? progress(s) : null; return (
          <li key={s.id} id={"sub-" + s.id} className={"tl-item " + (DOT[s.status] ?? "past")}>
            <i className="dot" aria-hidden="true" />
            <div className="tl-top"><div><h3>{s.packageName} <span className={"pill" + (s.status === "active" ? "" : s.status === "paused" || s.status === "pending" || s.status === "scheduled" ? " flag" : " off")} style={{ fontSize: 11.5 }}>{s.status}</span></h3>
              <div className="when">{fmtDate(s.startDate)}{s.endDate ? ` to ${fmtDate(s.endDate)}` : ""}{s.trainer ? ` · Trainer ${s.trainer.fullName}` : ""}</div></div>
              <button className="small ghost" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "Close" : LIVE.includes(s.status) && s.balanceDuePaise > 0 ? "Pay or manage" : LIVE.includes(s.status) ? "Manage" : "Open"}</button></div>
            {pr !== null && <div className="meter" aria-hidden="true"><i style={{ width: pr + "%" }} /></div>}
            <div className="row2"><span>{s.sessionsTotal != null ? `${s.sessionsTotal} sessions` : pr !== null ? `${100 - pr}% of the term left` : ""}</span>
              <span>{s.isComplimentary ? "Complimentary" : money(s.priceFinalPaise)}{s.balanceDuePaise > 0 && <> · <span className="due">{money(s.balanceDuePaise)} due</span></>}</span></div>
            {open === s.id && <div className="reveal" style={{ marginTop: 14 }}><SubscriptionPanel key={s.id} id={s.id} isAdmin={isAdmin} onChange={load} /></div>}
          </li>); })}
        <li className="tl-item start"><i className="dot" aria-hidden="true" /><div className="tl-top"><div><h3>Joined the studio</h3>
          <div className="when">{p.createdAt ? fmtDate(p.createdAt) : ""}{subs.length === 0 ? " · no membership yet" : ""}</div></div></div></li>
      </ol>
      <div className="folds">
        <Measurements personId={id} />
        {isAdmin && <RewardsCard personId={id} />}
      </div>
    </section>
    </div>
  </>);
}

function NewMembership({ personId, onDone, onCancel }: { personId: string; onDone: () => void; onCancel: () => void }) {
  const isAdmin = useUser().role === "ADMIN";
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [trainers, setTrainers] = useState<{ id: string; fullName: string }[]>([]);
  const [f, setF] = useState({ packageId: "", custom: false, name: "", price: "", days: "", sessions: "", trainerId: "", startDate: "", dtype: "", dvalue: "", free: false });
  const [check, setCheck] = useState<{ errors: string[]; warnings: string[] }>({ errors: [], warnings: [] });
  const [error, setError] = useState("");
  useEffect(() => { api<Pkg[]>("/packages").then((x) => setPkgs(x.filter((y: any) => y.status === "active"))); api<any[]>("/people/trainers").then(setTrainers); }, []);
  const pkg = pkgs.find((x) => x.id === f.packageId);
  useEffect(() => {
    if (f.custom || !f.packageId) return setCheck({ errors: [], warnings: [] });
    api(`/subscriptions/check?personId=${personId}&packageId=${f.packageId}${f.startDate ? `&startDate=${f.startDate}` : ""}`).then(setCheck).catch(() => {});
  }, [f.packageId, f.startDate, f.custom, personId]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  const original = f.custom ? rupeesToPaise(f.price || "0") : pkg?.pricePaise ?? 0;
  const dv = Number(f.dvalue || 0);
  const final = f.free ? 0 : f.dtype === "percent" ? Math.round(original * (100 - dv) / 100) : f.dtype === "fixed" ? original - rupeesToPaise(String(dv)) : f.dtype === "price" ? rupeesToPaise(String(dv)) : original;

  async function submit() {
    setError("");
    try {
      const discount = f.dtype && !f.free ? { type: f.dtype, value: f.dtype === "percent" ? dv : rupeesToPaise(String(dv)) } : undefined;
      const custom = f.custom ? { name: f.name, pricePaise: original, durationDays: f.days ? Number(f.days) : null, sessionCount: f.sessions ? Number(f.sessions) : null } : undefined;
      await api("/subscriptions", "POST", { personId, packageId: f.custom ? undefined : f.packageId, custom, trainerId: f.trainerId || undefined, startDate: f.startDate || undefined, discount, complimentary: f.free || undefined });
      onDone();
    } catch (e) { setError(errText(e)); }
  }
  return (<div className="panel-box reveal">
    <label className="check"><input type="checkbox" checked={f.custom} onChange={set("custom")} />Custom package (one-off duration or sessions)</label>
    {!f.custom ? (<><label>Package</label><select value={f.packageId} onChange={set("packageId")}><option value="">Choose…</option>
      {pkgs.map((x) => <option key={x.id} value={x.id}>{x.name} ({money(x.pricePaise)})</option>)}</select></>)
      : (<div className="row"><div><label>Name</label><input value={f.name} onChange={set("name")} /></div><div><label>Price ₹ (GST included)</label><input type="number" value={f.price} onChange={set("price")} /></div>
        <div><label>Days</label><Stepper  value={f.days} onChange={set("days")} /></div><div><label>Sessions</label><Stepper  value={f.sessions} onChange={set("sessions")} /></div></div>)}
    {(pkg?.requiresTrainer || f.trainerId) && <><label>Trainer</label><select value={f.trainerId} onChange={set("trainerId")}><option value="">Choose…</option>{trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></>}
    {!pkg?.requiresTrainer && !f.custom && <p className="mute" />}
    <div className="row"><div><label>Start date (blank = today)</label><input type="date" value={f.startDate} onChange={set("startDate")} /></div>
      <div><label>Discount</label><Pick value={f.dtype} onChange={set("dtype")}><option value="">None</option><option value="percent">Percent off</option><option value="fixed">Amount off (₹)</option><option value="price">Set final price (₹)</option></Pick></div></div>
    {f.dtype && <><label>{f.dtype === "percent" ? "Percent" : "Rupees"}</label><Stepper  value={f.dvalue} onChange={set("dvalue")} /></>}
    {isAdmin && <label className="check"><input type="checkbox" checked={f.free} onChange={set("free")} />Complimentary (free)</label>}
    {check.errors.map((m) => <p key={m} className="err">{m}</p>)}{check.warnings.map((m) => <p key={m} className="mute">{m}</p>)}
    <p>{f.dtype || f.free ? <>Original {money(original)} → final <strong>{money(final)}</strong></> : <>Price <strong>{money(original)}</strong></>} (GST included). Activates when at least half is paid.</p>
    {error && <p className="err">{error}</p>}
    <p><button disabled={check.errors.length > 0 || (!f.custom && !f.packageId)} onClick={submit}>Create membership</button>{" "}<button className="ghost" onClick={onCancel}>Cancel</button></p>
  </div>);
}

/** A payment's note in plain words: import markers are dropped, real remarks stay. */
function payNote(ref: string | null): string {
  if (!ref) return "";
  return ref.replace(/^Imported \([^)]*\)\s*[:.]?\s*/i, "").trim();
}

/** Plain-words history line. System reasons like "legacy:<id>" are never shown. */
function eventText(action: string, reason: string | null): { title: string; note: string } {
  const MAP: Record<string, string> = { legacy_import: "Imported from the old software", created: "Membership created", activated: "Activated", extended: "Extended", extend: "Extended", set_end: "End date changed", paused: "Paused", pause: "Paused", resumed: "Resumed", resume: "Resumed", cancelled: "Cancelled", cancel: "Cancelled", refunded: "Refunded", add_sessions: "Sessions added", deduct_sessions: "Sessions removed", session_used: "Session used", expired: "Expired", written_off: "Balance written off", write_off_undone: "Write-off undone" };
  const title = MAP[action] ?? (action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
  const note = (reason ?? "").replace(/\(?\blegacy:[0-9a-f-]+\)?/gi, "").replace(/\s{2,}/g, " ").trim();
  return { title, note };
}

function SubscriptionPanel({ id, isAdmin, onChange }: { id: string; isAdmin: boolean; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [pay, setPay] = useState({ amount: "", method: "cash", reference: "" });
  const [adj, setAdj] = useState({ action: "extend", value: "", reason: "" });
  const [msg, setMsg] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { const x = await api<Detail>(`/subscriptions/${id}`); setD(x); setPay((p) => ({ ...p, amount: String(x.balanceDuePaise / 100) })); }, [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return null;
  const run = async (fn: () => Promise<unknown>, ok = "") => { setError(""); setMsg(""); try { await fn(); setMsg(ok); await load(); onChange(); } catch (e) { setError(errText(e)); } };
  const body = (): Record<string, unknown> => {
    const base = { action: adj.action, reason: adj.reason };
    if (adj.action === "extend") return { ...base, days: Number(adj.value) };
    if (adj.action === "set_end") return { ...base, date: adj.value };
    if (adj.action.endsWith("sessions")) return { ...base, count: Number(adj.value) };
    return base;
  };
  return (<div className="panel-box">
    <h2>{d.packageName} <span className="pill">{d.status}</span></h2>
    <p>Price {money(d.priceFinalPaise)} · paid {money(d.paidPaise)} · balance due <strong>{money(d.balanceDuePaise)}</strong></p>
    {d.sessionsTotal != null && (<p>Sessions: <strong>{d.sessionsTotal - d.sessionsUsed} left</strong> of {d.sessionsTotal}
      {d.status === "active" && <> <button className="ghost small" onClick={() => run(() => api(`/attendance/subscriptions/${id}/use-session`, "POST"), "Session used")}>Use a session</button></>}
      {d.sessionUses.length > 0 && <span className="mute"> · used on {d.sessionUses.map((u) => `${u.usedOn.slice(5, 10)}${u.source === "manual" ? " (by staff)" : ""}`).join(", ")}</span>}</p>)}
    {d.balanceDuePaise > 0 && d.status !== "cancelled" && (<div className="row">
      <div><label>Amount ₹</label><input type="number" step="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
      <div><label>Method</label><Pick value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{["cash", "upi", "card", "bank", "other"].map((m) => <option key={m}>{m}</option>)}</Pick></div>
      <div><label>Reference</label><input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></div>
      <div style={{ alignSelf: "end" }}><button onClick={() => run(async () => { const r = await api<any>("/payments", "POST", { subscriptionId: id, amountPaise: rupeesToPaise(pay.amount), method: pay.method, reference: pay.reference || undefined });
        if (r.gstinMissing) setMsg("Payment recorded. Set the studio GSTIN in Settings so invoices show it."); }, "Payment recorded, invoice issued")}>Record payment</button></div></div>)}
    {d.payments && (<><h2 style={{ marginTop: 16 }}>Payments</h2><table><tbody>{d.payments.map((x) => (<tr key={x.id}>
      <td>{x.invoice?.invoiceNumber}{x.status === "voided" && <> <span className="pill off">void</span></>}</td><td>{x.receivedAt.slice(0, 10)}{payNote(x.reference) && <div className="mute pnote">{payNote(x.reference)}</div>}</td><td>{money(x.amountPaise)}{x.refunds.length ? <span className="mute"> (refunded {money(x.refunds.reduce((s, r) => s + r.amountPaise, 0))})</span> : null}</td><td>{x.method}</td>
      <td className="pacts"><a href={`/api/payments/${x.id}/invoice.pdf`} target="_blank">Invoice</a>
        {x.status === "recorded" && !x.refunds.length && <button type="button" className="link" onClick={() => { const r = window.prompt("Reason to void this payment?"); if (r) run(() => api(`/payments/${x.id}/void`, "POST", { reason: r }), "Payment voided"); }}>Void</button>}
        {x.status === "recorded" && <button type="button" className="link" onClick={() => { const a = window.prompt("Refund amount in ₹ (this cancels the membership)?", String(x.amountPaise / 100)); if (!a) return; const r = window.prompt("Reason?"); if (r) run(() => api(`/payments/${x.id}/refund`, "POST", { amountPaise: rupeesToPaise(a), reason: r }), "Refund recorded, membership cancelled"); }}>Refund</button>}</td></tr>))}</tbody></table></>)}
    {isAdmin && (() => {
      const live = LIVE.includes(d.status);
      const groups: [string, [string, string][]][] = [
        ["Dates", [["extend", "Extend"], ["set_end", "Set end date"]]],
        ...(d.sessionsTotal != null ? [["Sessions", [["add_sessions", "Add"], ["deduct_sessions", "Remove"]]] as [string, [string, string][]]] : []),
        ["Status", [...(d.status === "paused" ? [["resume", "Resume"]] : live ? [["pause", "Pause"]] : []), ...(live ? [["cancel", "Cancel membership"]] : [])] as [string, string][]],
      ];
      const needsNum = ["extend", "add_sessions", "deduct_sessions"].includes(adj.action);
      return (<div className="adjust"><h2>Adjust membership</h2>
        <div className="agroups">{groups.filter(([, o]) => o.length).map(([g, opts]) => (<div className="agroup" key={g}><span>{g}</span>
          <div className="chips" role="group" aria-label={g}>{opts.map(([v, l]) => <button type="button" key={v} className={"chip" + (adj.action === v ? " on" : "") + (v === "cancel" ? " bad" : "")} aria-pressed={adj.action === v} onClick={() => setAdj({ ...adj, action: v, value: "" })}>{l}</button>)}</div></div>))}</div>
        <div className="aform">
          {needsNum && <div><label>{adj.action === "extend" ? "Days" : "Sessions"}</label><Stepper value={adj.value} onChange={(e) => setAdj({ ...adj, value: e.target.value })} /></div>}
          {adj.action === "set_end" && <div><label>New end date</label><input type="date" value={adj.value} onChange={(e) => setAdj({ ...adj, value: e.target.value })} /></div>}
          <div className="grow"><label>Reason (required)</label><input value={adj.reason} placeholder="Why this change?" onChange={(e) => setAdj({ ...adj, reason: e.target.value })} /></div>
          <button type="button" className={adj.action === "cancel" ? "danger" : ""} disabled={adj.reason.length < 3} onClick={() => run(() => api(`/subscriptions/${id}/adjust`, "POST", body()), "Done")}>Apply</button>
        </div></div>);
    })()}
    {error && <p className="err">{error}</p>}{msg && <p className="ok">{msg}</p>}
    <h2 style={{ marginTop: 16 }}>History</h2>
    {d.events.map((e) => { const w = eventText(e.action, e.reason); return <p key={e.id} className="mute">{fmtDate(e.at)} · {w.title}{w.note ? ` (${w.note})` : ""}</p>; })}
  </div>);
}

const M_FIELDS: [string, string][] = [["weightKg", "Weight (kg)"], ["bodyFatPct", "Body fat (%)"], ["muscleMassKg", "Muscle mass (kg)"], ["heightCm", "Height (cm)"], ["chestCm", "Chest (cm)"], ["waistCm", "Waist (cm)"], ["hipCm", "Hips (cm)"], ["armCm", "Arm (cm)"], ["thighCm", "Thigh (cm)"]];

/** Body measurements: admins see any member, trainers only their own PT clients. */
function Measurements({ personId }: { personId: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const load = useCallback(() => api(`/people/${personId}/measurements`).then((r) => setRows(r.items)).catch(() => setDenied(true)), [personId]);
  useEffect(() => { load(); }, [load]);
  if (denied) return null;
  const save = async () => {
    setErr("");
    const body: Record<string, number> = {};
    for (const [k, v] of Object.entries(form)) if (v.trim() !== "") body[k] = Number(v);
    try { await api(`/people/${personId}/measurements`, "POST", body); setForm({}); load(); } catch (e) { setErr(errText(e)); }
  };
  return (<details className="fold"><summary>Body measurements{rows && rows.length > 0 && <small>{rows.length} on record</small>}</summary><div className="in">
    {!adding ? <p><button className="ghost small" onClick={() => setAdding(true)}>Add measurements</button></p> : (<div className="panel-box reveal">
      <div className="row">{M_FIELDS.map(([k, l]) => (<div key={k}><label htmlFor={"m-" + k}>{l}</label><input id={"m-" + k} type="number" step="0.1" min="0" value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>))}</div>
      <p style={{ display: "flex", gap: 10 }}><button onClick={async () => { await save(); setAdding(false); }} disabled={Object.values(form).every((v) => !v?.trim())}>Save measurements</button><button className="ghost" onClick={() => setAdding(false)}>Cancel</button></p>
      {err && <p className="err">{err}</p>}</div>)}
    {rows && rows.length > 0 ? (<table><thead><tr><th>Date</th><th>Measurements</th></tr></thead><tbody>
      {[...rows].reverse().map((r) => (<tr key={r.id}><td className="num">{r.measuredOn}</td><td>{M_FIELDS.filter(([k]) => r[k] != null).map(([k, l]) => `${l.split(" (")[0]} ${r[k]}`).join(" · ")}</td></tr>))}</tbody></table>) : <p className="empty">Nothing recorded yet.</p>}
  </div></details>);
}

/** Balance, level and manual adjustments (admins only). Every change is logged with its reason. */
function RewardsCard({ personId }: { personId: string }) {
  const [r, setR] = useState<any>(null);
  const [adj, setAdj] = useState(false);
  const [f, setF] = useState({ kind: "coin", amount: "", reason: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api(`/rewards/member/${personId}`).then(setR).catch(() => {}), [personId]);
  useEffect(() => { load(); }, [load]);
  if (!r) return null;
  const apply = async () => { setErr(""); setMsg(""); try { setR(await api("/rewards/manual", "POST", { personId, kind: f.kind, amount: Math.round(+f.amount), reason: f.reason })); setF({ ...f, amount: "", reason: "" }); setMsg("Saved"); } catch (e) { setErr(errText(e)); } };
  return (<details className="fold"><summary>Rewards<small>Level {r.level} · {r.xp} XP · {r.coins} coins</small></summary><div className="in">
    <p className="num">Streak {r.streak.current} {r.streak.current === 1 ? "week" : "weeks"} (best {r.streak.longest}) · {r.visitTotal} rewarded visits</p>
    {!adj ? <p><button className="ghost small" onClick={() => setAdj(true)}>Adjust coins or XP</button></p> : (<div className="panel-box reveal">
      <div className="row"><div><label>Adjust</label><Pick value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="coin">Coins</option><option value="xp">XP</option></Pick></div>
        <div><label>Amount (negative takes away)</label><input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div></div>
      <label>Reason (required, the member sees it)</label><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      <p style={{ display: "flex", gap: 10 }}><button onClick={apply} disabled={!f.amount || Number(f.amount) === 0 || f.reason.trim().length < 3}>Apply</button><button className="ghost" onClick={() => setAdj(false)}>Cancel</button></p>
      {err && <p className="err">{err}</p>}</div>)}
    {msg && <p className="ok">{msg}</p>}
    {r.recent.length > 0 && (<table><tbody>{r.recent.slice(0, 8).map((l: any) => (<tr key={l.id}><td className="num">{l.at.slice(0, 10)}</td><td>{l.reason}</td><td className="amt">{l.amount > 0 ? "+" : ""}{l.amount} {l.kind === "xp" ? "XP" : "coins"}</td></tr>))}</tbody></table>)}
  </div></details>);
}
