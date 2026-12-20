"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { defaultPassword, normalizePhone } from "@zivon/shared";
import { api, errText, money, rupeesToPaise } from "../../../../lib/api";

const blank = { fullName: "", phone: "", email: "", dob: "", gender: "", emergencyContact: "", guardianName: "", guardianContact: "", guardianConsent: false, biometricConsent: false, deviceUserId: "",
  packageId: "", trainerId: "", startDate: "", payAmount: "", payMethod: "cash", payDate: "", payRef: "" };
type F = typeof blank;
interface Clash { field: string; personId: string; fullName: string; status: string; memberCode: string | null }
interface Pkg { id: string; name: string; pricePaise: number; requiresTrainer: boolean; durationDays: number | null; sessionCount: number | null; status?: string; code?: string | null }
interface Done { id: string | null; memberCode: string | null; fullName: string; phone: string; defaultPassword: string; membership: string | null; membershipState: "none" | "saving" | "saved" | "failed";
  paid: number; payState: "none" | "saving" | "saved" | "failed"; paymentId: string | null }

const ageOf = (dob: string) => { const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
const digits = (s: string) => normalizePhone(s).replace(/\D/g, "");
const GENDERS = [["male", "Male"], ["female", "Female"], ["other", "Other"]] as const;

/** One message per field, empty string when fine. Shown after the field is left, so people are not scolded while typing. */
function problems(f: F, minor: boolean): Partial<Record<keyof F, string>> {
  const p: Partial<Record<keyof F, string>> = {};
  const name = f.fullName.trim();
  if (name.length < 2) p.fullName = "Enter the client's full name"; else if (/\d/.test(name)) p.fullName = "A name shouldn't contain numbers";
  if (digits(f.phone).length !== 10) p.phone = "Enter a 10-digit mobile number";
  if (!f.email.trim()) p.email = "Email is required"; else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) p.email = "That doesn't look like an email address";
  if (!f.dob) p.dob = "Enter the date of birth"; else if (new Date(f.dob) > new Date()) p.dob = "Date of birth can't be in the future"; else if (new Date(f.dob).getFullYear() < 1920) p.dob = "Check the year";
  if (f.emergencyContact && digits(f.emergencyContact).length < 10 && !/[a-z]/i.test(f.emergencyContact)) p.emergencyContact = "Enter a 10-digit number";
  if (minor) {
    if (f.guardianName.trim().length < 2) p.guardianName = "Guardian name is required under 18";
    if (digits(f.guardianContact).length !== 10) p.guardianContact = "Enter the guardian's 10-digit number";
  }
  if (f.deviceUserId && !/^\w{1,20}$/.test(f.deviceUserId)) p.deviceUserId = "Letters and numbers only, up to 20";
  return p;
}

function Field({ label, w, err, ok, hint, children }: { label: string; w: number | string; err?: string; ok?: boolean; hint?: string; children: React.ReactNode }) {
  return (<div className={"rf" + (err ? " bad" : ok ? " good" : "")} style={{ width: w }}>
    <label>{label}{ok && !err && <i className="tick" aria-label="looks good">✓</i>}</label>{children}
    {err ? <small className="msg" role="alert">{err}</small> : hint ? <small className="hint">{hint}</small> : null}</div>);
}

const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["bank", "Bank"]] as const;
const todayStr = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export default function Register() {
  const [f, setF] = useState(blank);
  const [touched, setTouched] = useState<Partial<Record<keyof F, boolean>>>({});
  const [clashes, setClashes] = useState<Clash[]>([]);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [trainers, setTrainers] = useState<{ id: string; fullName: string }[]>([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const minor = f.dob ? ageOf(f.dob) < 18 : false;
  const pr = problems(f, minor);
  const pkg = pkgs.find((x) => x.id === f.packageId);
  const pricePaise = pkg?.pricePaise ?? 0;
  const paidPaise = f.payAmount === "" ? 0 : rupeesToPaise(f.payAmount);
  const payBad = !pkg ? undefined : isNaN(paidPaise) || paidPaise < 0 ? "Enter an amount" : paidPaise > pricePaise ? `More than the price (${money(pricePaise)})` : undefined;

  useEffect(() => { fetch("/api/health/ready").catch(() => {}); // wake the server while the form is being filled
    api<Pkg[]>("/packages").then((x) => setPkgs(x.filter((y) => y.status === "active"))).catch(() => {}); api<{ id: string; fullName: string }[]>("/people/trainers").then(setTrainers).catch(() => {}); }, []);

  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const choosePkg = (e: React.ChangeEvent<HTMLSelectElement>) => { const p = pkgs.find((x) => x.id === e.target.value);
    setF({ ...f, packageId: e.target.value, trainerId: "", payAmount: p ? String(p.pricePaise / 100) : "" }); };
  const blur = (k: keyof F) => () => setTouched((t) => ({ ...t, [k]: true }));
  const err = (k: keyof F) => (touched[k] ? pr[k] : undefined);
  const clash = (field: string) => clashes.find((c) => c.field === field);
  const fieldErr = (k: keyof F, clashKey?: string) => { const c = clashKey ? clash(clashKey) : undefined;
    return err(k) ?? (c ? `Already belongs to ${c.fullName}${c.memberCode ? ` (${c.memberCode})` : ""}${c.status === "archived" ? ", archived" : ""}` : undefined); };
  const okField = (k: keyof F, clashKey?: string) => !!f[k] && !pr[k] && !(clashKey && clash(clashKey)) && !!touched[k];

  // duplicate check as soon as a phone, email or device ID looks complete
  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (digits(f.phone).length === 10) qs.set("phone", f.phone);
      if (!pr.email && f.email) qs.set("email", f.email);
      if (f.deviceUserId) qs.set("deviceUserId", f.deviceUserId);
      if (![...qs.keys()].length) return setClashes([]);
      api<Clash[]>(`/people/check?${qs}`).then(setClashes).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.phone, f.email, f.deviceUserId]);

  const keys: (keyof F)[] = ["fullName", "phone", "email", "dob", ...(minor ? (["guardianName", "guardianContact"] as (keyof F)[]) : [])];
  const detailsBad = keys.some((k) => pr[k]) || clashes.some((c) => c.field !== "deviceUserId") || !!pr.deviceUserId || !!clash("deviceUserId");
  const needsTrainer = !!pkg?.requiresTrainer && !f.trainerId;
  const canSubmit = !detailsBad && f.biometricConsent && (!minor || f.guardianConsent) && !needsTrainer && !payBad;

  function submit() {
    setTouched((t) => ({ ...t, ...Object.fromEntries(keys.map((k) => [k, true])) }));
    if (detailsBad) { setTimeout(() => formRef.current?.querySelector(".rf.bad input, .rf.bad select")?.scrollIntoView({ block: "center" }), 0); return; }
    if (!canSubmit) return;
    setError("");
    const phone = normalizePhone(f.phone);
    setDone({ id: null, memberCode: null, fullName: f.fullName.trim(), phone, defaultPassword: defaultPassword(phone), membership: pkg?.name ?? null, membershipState: pkg ? "saving" : "none",
      paid: pkg ? paidPaise : 0, payState: pkg && paidPaise > 0 ? "saving" : "none", paymentId: null });
    const body = { ...f, phone, email: f.email.trim(), gender: f.gender || undefined, emergencyContact: f.emergencyContact || undefined, deviceUserId: f.deviceUserId || undefined,
      guardianName: minor ? f.guardianName : undefined, guardianContact: minor ? f.guardianContact : undefined, guardianConsent: minor ? f.guardianConsent : undefined,
      packageId: undefined, trainerId: undefined, startDate: undefined, payAmount: undefined, payMethod: undefined, payDate: undefined, payRef: undefined };
    api<{ id: string; memberCode: string; fullName: string; defaultPassword: string }>("/people/members", "POST", body).then(async (r) => {
      setDone((d) => d && { ...d, id: r.id, memberCode: r.memberCode, defaultPassword: r.defaultPassword });
      if (pkg) {
        let subId = "";
        try { const sub = await api<{ id: string }>("/subscriptions", "POST", { personId: r.id, packageId: pkg.id, trainerId: f.trainerId || undefined, startDate: f.startDate || undefined }); subId = sub.id;
          setDone((d) => d && { ...d, membershipState: "saved" });
        } catch { setDone((d) => d && { ...d, membershipState: "failed", payState: d.payState === "none" ? "none" : "failed" }); return; }
        if (paidPaise > 0) {
          try { const pay = await api<{ payment: { id: string } }>("/payments", "POST", { subscriptionId: subId, amountPaise: paidPaise, method: f.payMethod, reference: f.payRef || undefined,
              receivedAt: f.payDate ? new Date(`${f.payDate}T12:00:00+05:30`).toISOString() : undefined });
            setDone((d) => d && { ...d, payState: "saved", paymentId: pay.payment.id });
          } catch { setDone((d) => d && { ...d, payState: "failed" }); }
        }
      }
    }).catch((e) => { setDone(null); setError(`Couldn't save: ${errText(e)}`); });
  }

  if (done) return (<div className="card"><h1>Registered</h1>
    <p><strong>{done.fullName}</strong> is now member {done.memberCode ? <strong>{done.memberCode}</strong> : <span className="saving">saving…</span>}.</p>
    {done.membership && <p>{done.membershipState === "saved" ? <>Membership added: <strong>{done.membership}</strong>.</> : done.membershipState === "failed"
      ? <span className="err">The member was saved but the membership wasn't. Add it from the profile.</span> : <>Adding membership <strong>{done.membership}</strong>… <span className="saving" /></>}</p>}
    {done.payState !== "none" && <p>{done.payState === "saved" ? <>Payment of <strong>{money(done.paid)}</strong> recorded. {done.paymentId && <a href={`/api/payments/${done.paymentId}/invoice.pdf`} target="_blank">Open receipt</a>}</>
      : done.payState === "failed" ? <span className="err">The payment wasn't recorded. Record it from Payments, then Record payment.</span> : <>Recording payment of <strong>{money(done.paid)}</strong>… <span className="saving" /></>}</p>}
    <p>Hand over the login: Member ID, phone or email, with password <strong>{done.defaultPassword}</strong>. It must be changed at first login.</p>
    <p className="mute">Enrol fingerprint and face on the device with the device user ID, if not done yet.</p>
    <p>{done.id ? <Link href={`/staff/members/${done.id}`}><button>Open profile</button></Link> : <button disabled>Open profile</button>}{" "}
      <Link href="/staff/members/new" onClick={() => { setDone(null); setF(blank); setTouched({}); }}><button className="ghost">Register another</button></Link></p></div>);

  return (<div className="reg" ref={formRef}>
    <div className="page-head"><h1>Register client</h1></div>
    <section className="reg-sec"><h2>Client</h2>
      <div className="rgrid">
        <Field label="Full name" w={250} err={fieldErr("fullName")} ok={okField("fullName")}><input value={f.fullName} onChange={set("fullName")} onBlur={blur("fullName")} autoComplete="off" autoFocus /></Field>
        <Field label="Mobile" w={140} err={fieldErr("phone", "phone")} ok={okField("phone", "phone")}><input value={f.phone} onChange={set("phone")} onBlur={blur("phone")} inputMode="tel" autoComplete="off" /></Field>
        <Field label="Email" w={250} err={fieldErr("email", "email")} ok={okField("email", "email")}><input type="email" value={f.email} onChange={set("email")} onBlur={blur("email")} autoComplete="off" /></Field>
        <Field label="Date of birth" w={140} err={fieldErr("dob")} ok={okField("dob")} hint={f.dob && !pr.dob ? `Age ${ageOf(f.dob)}` : undefined}><input type="date" value={f.dob} onChange={set("dob")} onBlur={blur("dob")} /></Field>
        <div className="rf"><label>Gender <span className="mute">optional</span></label>
          <div className="seg" role="radiogroup" aria-label="Gender">{GENDERS.map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={f.gender === v} className={f.gender === v ? "on" : ""} onClick={() => setF({ ...f, gender: f.gender === v ? "" : v })}>{l}</button>))}</div></div>
        <Field label="Emergency contact" w={140} err={fieldErr("emergencyContact")}><input value={f.emergencyContact} onChange={set("emergencyContact")} onBlur={blur("emergencyContact")} inputMode="tel" autoComplete="off" /></Field>
        {minor && <><Field label="Guardian name" w={220} err={fieldErr("guardianName")} ok={okField("guardianName")}><input value={f.guardianName} onChange={set("guardianName")} onBlur={blur("guardianName")} /></Field>
          <Field label="Guardian mobile" w={140} err={fieldErr("guardianContact")} ok={okField("guardianContact")}><input value={f.guardianContact} onChange={set("guardianContact")} onBlur={blur("guardianContact")} inputMode="tel" /></Field></>}
      </div>
      {clashes.filter((c) => c.field !== "deviceUserId").map((c) => (<p key={c.field + c.personId} className="err" style={{ marginTop: 10 }}>This {c.field} is already used. <Link href={`/staff/members/${c.personId}`}>Open {c.fullName}</Link></p>))}
    </section>

    <section className="reg-sec"><h2>Membership <span className="mute">optional, can be added later</span></h2>
      <div className="rgrid">
        <Field label="Package" w={300}><select value={f.packageId} onChange={choosePkg}><option value="">No membership yet</option>
          {pkgs.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ""}{p.name} · ₹{(p.pricePaise / 100).toLocaleString("en-IN")}</option>)}</select></Field>
        {pkg?.requiresTrainer && <Field label="Trainer" w={170} err={touched.trainerId && needsTrainer ? "Choose a trainer" : undefined}><select value={f.trainerId} onChange={set("trainerId")} onBlur={blur("trainerId")}><option value="">Choose…</option>{trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></Field>}
        {pkg && <Field label="Starts" w={140} hint="Blank is today"><input type="date" value={f.startDate} onChange={set("startDate")} /></Field>}
      </div>
      {pkg && <div className="rgrid" style={{ marginTop: 14 }}>
        <Field label="Paid now (₹)" w={110} err={payBad} hint={!payBad && paidPaise >= 1000000 ? `Reads as ${money(paidPaise)}. Check the digits.` : !payBad && paidPaise < pricePaise ? `${money(pricePaise - paidPaise)} stays due` : undefined}><input type="number" min="0" step="0.01" value={f.payAmount} onChange={set("payAmount")} /></Field>
        <div className="rf"><label>Mode</label><div className="seg" role="radiogroup" aria-label="Payment mode">{METHODS.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={f.payMethod === v} className={f.payMethod === v ? "on" : ""} onClick={() => setF({ ...f, payMethod: v })}>{l}</button>))}</div></div>
        <Field label="Paid on" w={140}><input type="date" max={todayStr()} value={f.payDate || todayStr()} onChange={set("payDate")} /></Field>
        {f.payMethod !== "cash" && <Field label="Reference" w={150}><input value={f.payRef} onChange={set("payRef")} placeholder="Txn or last 4" /></Field>}
      </div>}
    </section>

    <section className="reg-sec"><h2>Entry and consent</h2>
      <div className="rgrid"><Field label="Device user ID" w={170} err={fieldErr("deviceUserId", "deviceUserId")} hint="Optional, from enrolment"><input value={f.deviceUserId} onChange={set("deviceUserId")} onBlur={blur("deviceUserId")} /></Field></div>
      <label className="check"><input type="checkbox" checked={f.biometricConsent} onChange={set("biometricConsent")} />The client agrees to fingerprint and face data being used for gym entry</label>
      {minor && <label className="check"><input type="checkbox" checked={f.guardianConsent} onChange={set("guardianConsent")} />The guardian also agrees (client is under 18)</label>}
    </section>
    {error && <p className="err">{error}</p>}
    <p style={{ marginTop: 18 }}><button disabled={!canSubmit} onClick={submit}>Register</button></p>
  </div>);
}
