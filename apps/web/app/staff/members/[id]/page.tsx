"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errText, money, rupeesToPaise } from "../../../../lib/api";
import { useUser } from "../../../../lib/user-context";

interface Person { id: string; fullName: string; phone: string; email: string | null; dob: string | null; status: string; balanceDuePaise: number;
  member: { memberCode: string; deviceUserId: string | null; biometricConsentAt: string | null; guardianName: string | null; guardianContact: string | null } }
interface Sub { id: string; packageName: string; status: string; startDate: string; endDate: string | null; sessionsTotal: number | null; priceFinalPaise: number; paidPaise: number; balanceDuePaise: number; trainer: { fullName: string } | null; isComplimentary: boolean }
interface Pkg { id: string; name: string; pricePaise: number; requiresTrainer: boolean; durationDays: number | null; sessionCount: number | null }
interface Detail extends Sub { sessionsUsed: number; sessionUses: { id: string; usedOn: string; source: string }[]; trainerId: string | null; events: { id: string; action: string; reason: string | null; at: string }[];
  payments?: { id: string; amountPaise: number; method: string; status: string; reference: string | null; receivedAt: string; invoice: { invoiceNumber: string } | null; refunds: { amountPaise: number }[] }[] }

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const isAdmin = useUser().role === "ADMIN";
  const [p, setP] = useState<Person | null>(null);
  const [err, setErr] = useState("");
  const [subs, setSubs] = useState<Sub[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    try { setP(await api(`/people/${id}`)); setSubs(await api(`/subscriptions?personId=${id}`)); } catch (e) { setErr(errText(e)); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (err) return <div className="card"><h1>Member</h1><p className="err">{err}</p></div>;
  if (!p) return <p className="mute">Loading…</p>;

  const setStatus = async (status: string) => {
    const reason = window.prompt(`Reason to set this member ${status}?`); if (!reason) return;
    try { await api(`/people/${id}/status`, "POST", { status, reason }); await load(); } catch (e) { setNote(errText(e)); }
  };
  return (<>
    <div className="card">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/staff/members">Members</Link><span aria-hidden="true">/</span><span>{p.fullName}</span></nav>
      <h1>{p.fullName} <span className={"pill" + (p.status === "active" ? "" : " off")}>{p.status}</span></h1>
      <p>{p.member.memberCode} · {p.phone}{p.email ? ` · ${p.email}` : ""}</p>
      <p className="mute">Device user ID: {p.member.deviceUserId ?? "not set"} · Biometric consent: {p.member.biometricConsentAt ? p.member.biometricConsentAt.slice(0, 10) : "none"}
        {p.member.guardianName ? ` · Guardian: ${p.member.guardianName} (${p.member.guardianContact})` : ""}</p>
      <p>Balance due: <strong>{money(p.balanceDuePaise)}</strong></p>
      {isAdmin && <p>
        {p.status === "active" && <><button className="ghost" onClick={() => setStatus("suspended")}>Suspend</button>{" "}<button className="ghost" onClick={() => setStatus("archived")}>Archive</button>{" "}</>}
        {p.status !== "active" && <><button className="ghost" onClick={() => setStatus("active")}>{p.status === "archived" ? "Restore" : "Unsuspend"}</button>{" "}</>}
        <button className="ghost" onClick={async () => { if (!confirm("Reset to the default password and sign them out?")) return;
          try { const r = await api<{ defaultPassword: string }>(`/people/${id}/reset-password`, "POST"); setNote(`Password reset. New default password: ${r.defaultPassword}`); } catch (e) { setNote(errText(e)); } }}>Reset password</button></p>}
      {note && <p className="ok">{note}</p>}
    </div>

    {isAdmin && <RewardsCard personId={id} />}
    <Measurements personId={id} />

    <div className="card">
      <h2>Memberships</h2>
      {!adding && p.status !== "archived" && <p><button onClick={() => setAdding(true)}>New membership</button></p>}
      {adding && <NewMembership personId={id} onDone={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} />}
      <table><thead><tr><th>Package</th><th>Dates</th><th>Price</th><th>Balance</th><th>Status</th><th /></tr></thead><tbody>
        {subs.map((s) => (<tr key={s.id}><td>{s.packageName}{s.trainer ? <div className="mute">Trainer: {s.trainer.fullName}</div> : null}</td>
          <td>{s.startDate.slice(0, 10)}{s.endDate ? ` to ${s.endDate.slice(0, 10)}` : ""}{s.sessionsTotal != null ? <div className="mute">{s.sessionsTotal} sessions</div> : null}</td>
          <td>{s.isComplimentary ? "Free" : money(s.priceFinalPaise)}</td><td>{money(s.balanceDuePaise)}</td>
          <td><span className={"pill" + (["active", "scheduled"].includes(s.status) ? "" : " off")}>{s.status}</span></td>
          <td><button className="ghost" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "Close" : "Open"}</button></td></tr>))}
      </tbody></table>
      {subs.length === 0 && <p className="mute">No memberships yet.</p>}
    </div>
    {open && <SubscriptionPanel key={open} id={open} isAdmin={isAdmin} onChange={load} />}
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
  return (<div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
    <label className="check"><input type="checkbox" checked={f.custom} onChange={set("custom")} />Custom package (one-off duration or sessions)</label>
    {!f.custom ? (<><label>Package</label><select value={f.packageId} onChange={set("packageId")}><option value="">Choose…</option>
      {pkgs.map((x) => <option key={x.id} value={x.id}>{x.name} ({money(x.pricePaise)})</option>)}</select></>)
      : (<div className="row"><div><label>Name</label><input value={f.name} onChange={set("name")} /></div><div><label>Price ₹ (GST included)</label><input type="number" value={f.price} onChange={set("price")} /></div>
        <div><label>Days</label><input type="number" value={f.days} onChange={set("days")} /></div><div><label>Sessions</label><input type="number" value={f.sessions} onChange={set("sessions")} /></div></div>)}
    {(pkg?.requiresTrainer || f.trainerId) && <><label>Trainer</label><select value={f.trainerId} onChange={set("trainerId")}><option value="">Choose…</option>{trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></>}
    {!pkg?.requiresTrainer && !f.custom && <p className="mute" />}
    <div className="row"><div><label>Start date (blank = today)</label><input type="date" value={f.startDate} onChange={set("startDate")} /></div>
      <div><label>Discount</label><select value={f.dtype} onChange={set("dtype")}><option value="">None</option><option value="percent">Percent off</option><option value="fixed">Amount off (₹)</option><option value="price">Set final price (₹)</option></select></div></div>
    {f.dtype && <><label>{f.dtype === "percent" ? "Percent" : "Rupees"}</label><input type="number" value={f.dvalue} onChange={set("dvalue")} /></>}
    {isAdmin && <label className="check"><input type="checkbox" checked={f.free} onChange={set("free")} />Complimentary (free)</label>}
    {check.errors.map((m) => <p key={m} className="err">{m}</p>)}{check.warnings.map((m) => <p key={m} className="mute">{m}</p>)}
    <p>{f.dtype || f.free ? <>Original {money(original)} → final <strong>{money(final)}</strong></> : <>Price <strong>{money(original)}</strong></>} (GST included). Activates when at least half is paid.</p>
    {error && <p className="err">{error}</p>}
    <p><button disabled={check.errors.length > 0 || (!f.custom && !f.packageId)} onClick={submit}>Create membership</button>{" "}<button className="ghost" onClick={onCancel}>Cancel</button></p>
  </div>);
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
  return (<div className="card">
    <h2>{d.packageName} <span className="pill">{d.status}</span></h2>
    <p>Price {money(d.priceFinalPaise)} · paid {money(d.paidPaise)} · balance due <strong>{money(d.balanceDuePaise)}</strong></p>
    {d.sessionsTotal != null && (<p>Sessions: <strong>{d.sessionsTotal - d.sessionsUsed} left</strong> of {d.sessionsTotal}
      {d.status === "active" && <> <button className="ghost small" onClick={() => run(() => api(`/attendance/subscriptions/${id}/use-session`, "POST"), "Session used")}>Use a session</button></>}
      {d.sessionUses.length > 0 && <span className="mute"> · used on {d.sessionUses.map((u) => `${u.usedOn.slice(5, 10)}${u.source === "manual" ? " (by staff)" : ""}`).join(", ")}</span>}</p>)}
    {d.balanceDuePaise > 0 && d.status !== "cancelled" && (<div className="row">
      <div><label>Amount ₹</label><input type="number" step="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
      <div><label>Method</label><select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{["cash", "upi", "card", "bank", "other"].map((m) => <option key={m}>{m}</option>)}</select></div>
      <div><label>Reference</label><input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></div>
      <div style={{ alignSelf: "end" }}><button onClick={() => run(async () => { const r = await api<any>("/payments", "POST", { subscriptionId: id, amountPaise: rupeesToPaise(pay.amount), method: pay.method, reference: pay.reference || undefined });
        if (r.gstinMissing) setMsg("Payment recorded. Set the studio GSTIN in Settings so invoices show it."); }, "Payment recorded, invoice issued")}>Record payment</button></div></div>)}
    {d.payments && (<><h2 style={{ marginTop: 16 }}>Payments</h2><table><tbody>{d.payments.map((x) => (<tr key={x.id}>
      <td>{x.invoice?.invoiceNumber}{x.status === "voided" && <> <span className="pill off">void</span></>}</td><td>{x.receivedAt.slice(0, 10)}</td><td>{money(x.amountPaise)}{x.refunds.length ? <span className="mute"> (refunded {money(x.refunds.reduce((s, r) => s + r.amountPaise, 0))})</span> : null}</td><td>{x.method}</td>
      <td><a href={`/api/payments/${x.id}/invoice.pdf`} target="_blank">Invoice</a>{" "}
        {x.status === "recorded" && !x.refunds.length && <button className="ghost" onClick={() => { const r = window.prompt("Reason to void this payment?"); if (r) run(() => api(`/payments/${x.id}/void`, "POST", { reason: r }), "Payment voided"); }}>Void</button>}{" "}
        {x.status === "recorded" && <button className="ghost" onClick={() => { const a = window.prompt("Refund amount in ₹ (this cancels the membership)?", String(x.amountPaise / 100)); if (!a) return; const r = window.prompt("Reason?"); if (r) run(() => api(`/payments/${x.id}/refund`, "POST", { amountPaise: rupeesToPaise(a), reason: r }), "Refund recorded, membership cancelled"); }}>Refund</button>}</td></tr>))}</tbody></table></>)}
    {isAdmin && (<><h2 style={{ marginTop: 16 }}>Adjust membership</h2><div className="row">
      <div><label>Action</label><select value={adj.action} onChange={(e) => setAdj({ ...adj, action: e.target.value })}>
        {[["extend", "Extend by days"], ["set_end", "Set end date"], ["add_sessions", "Add sessions"], ["deduct_sessions", "Remove sessions"], ["pause", "Pause"], ["resume", "Resume"], ["cancel", "Cancel"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      {["extend", "add_sessions", "deduct_sessions"].includes(adj.action) && <div><label>Number</label><input type="number" value={adj.value} onChange={(e) => setAdj({ ...adj, value: e.target.value })} /></div>}
      {adj.action === "set_end" && <div><label>Date</label><input type="date" value={adj.value} onChange={(e) => setAdj({ ...adj, value: e.target.value })} /></div>}
      <div><label>Reason (required)</label><input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} /></div></div>
      <p><button className={adj.action === "cancel" ? "danger" : "ghost"} disabled={adj.reason.length < 3} onClick={() => run(() => api(`/subscriptions/${id}/adjust`, "POST", body()), "Done")}>Apply</button></p></>)}
    {error && <p className="err">{error}</p>}{msg && <p className="ok">{msg}</p>}
    <h2 style={{ marginTop: 16 }}>History</h2>
    {d.events.map((e) => <p key={e.id} className="mute">{e.at.slice(0, 16).replace("T", " ")} · {e.action.replace(/_/g, " ")}{e.reason ? ` (${e.reason})` : ""}</p>)}
  </div>);
}

const M_FIELDS: [string, string][] = [["weightKg", "Weight (kg)"], ["bodyFatPct", "Body fat (%)"], ["muscleMassKg", "Muscle mass (kg)"], ["heightCm", "Height (cm)"], ["chestCm", "Chest (cm)"], ["waistCm", "Waist (cm)"], ["hipCm", "Hips (cm)"], ["armCm", "Arm (cm)"], ["thighCm", "Thigh (cm)"]];

/** Body measurements: admins see any member, trainers only their own PT clients. */
function Measurements({ personId }: { personId: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [denied, setDenied] = useState(false);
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
  return (<div className="card">
    <h2>Body measurements</h2>
    <div className="row">{M_FIELDS.map(([k, l]) => (<div key={k}><label htmlFor={"m-" + k}>{l}</label><input id={"m-" + k} type="number" step="0.1" min="0" value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>))}</div>
    <p><button onClick={save} disabled={Object.values(form).every((v) => !v?.trim())}>Save measurements</button></p>
    {err && <p className="err">{err}</p>}
    {rows && rows.length > 0 && (<table><thead><tr><th>Date</th><th>Measurements</th></tr></thead><tbody>
      {[...rows].reverse().map((r) => (<tr key={r.id}><td>{r.measuredOn}</td><td>{M_FIELDS.filter(([k]) => r[k] != null).map(([k, l]) => `${l.split(" (")[0]} ${r[k]}`).join(" · ")}</td></tr>))}</tbody></table>)}
  </div>);
}

/** Balance, level and manual adjustments (admins only). Every change is logged with its reason. */
function RewardsCard({ personId }: { personId: string }) {
  const [r, setR] = useState<any>(null);
  const [f, setF] = useState({ kind: "coin", amount: "", reason: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api(`/rewards/member/${personId}`).then(setR).catch(() => {}), [personId]);
  useEffect(() => { load(); }, [load]);
  if (!r) return null;
  const apply = async () => { setErr(""); setMsg(""); try { setR(await api("/rewards/manual", "POST", { personId, kind: f.kind, amount: Math.round(+f.amount), reason: f.reason })); setF({ ...f, amount: "", reason: "" }); setMsg("Saved"); } catch (e) { setErr(errText(e)); } };
  return (<div className="card">
    <h2>Rewards</h2>
    <p>Level <strong>{r.level}</strong> · {r.xp} XP · <strong>{r.coins}</strong> coins · streak {r.streak.current} {r.streak.current === 1 ? "week" : "weeks"} (best {r.streak.longest}) · {r.visitTotal} rewarded visits</p>
    <div className="row"><div><label>Adjust</label><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="coin">Coins</option><option value="xp">XP</option></select></div>
      <div><label>Amount (negative takes away)</label><input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div></div>
    <label>Reason (required, the member sees it)</label><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
    <p><button onClick={apply} disabled={!f.amount || Number(f.amount) === 0 || f.reason.trim().length < 3}>Apply</button></p>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    {r.recent.length > 0 && (<table><tbody>{r.recent.slice(0, 8).map((l: any) => (<tr key={l.id}><td>{l.at.slice(0, 10)}</td><td>{l.reason}</td><td className="num">{l.amount > 0 ? "+" : ""}{l.amount} {l.kind === "xp" ? "XP" : "coins"}</td></tr>))}</tbody></table>)}
  </div>);
}
