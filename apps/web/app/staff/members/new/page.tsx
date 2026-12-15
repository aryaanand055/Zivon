"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText } from "../../../../lib/api";

const blank = { fullName: "", phone: "", email: "", dob: "", gender: "", emergencyContact: "", guardianName: "", guardianContact: "", guardianConsent: false, biometricConsent: false, deviceUserId: "" };
interface Clash { field: string; personId: string; fullName: string; status: string; memberCode: string | null }
const age = (dob: string) => { if (!dob) return 99; const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };

export default function Register() {
  const [step, setStep] = useState(1);
  const [f, setF] = useState(blank);
  const [clashes, setClashes] = useState<Clash[]>([]);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ id: string; memberCode: string; defaultPassword: string; fullName: string } | null>(null);
  const minor = age(f.dob) < 18;
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  // live duplicate check while typing phone, email or device id
  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (f.phone.replace(/\D/g, "").length >= 10) qs.set("phone", f.phone);
      if (f.email.includes("@")) qs.set("email", f.email);
      if (f.deviceUserId) qs.set("deviceUserId", f.deviceUserId);
      if (![...qs.keys()].length) return setClashes([]);
      api<Clash[]>(`/people/check?${qs}`).then(setClashes).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [f.phone, f.email, f.deviceUserId]);

  async function submit() {
    setError("");
    try {
      const body = { ...f, email: f.email || undefined, gender: f.gender || undefined, emergencyContact: f.emergencyContact || undefined, deviceUserId: f.deviceUserId || undefined,
        guardianName: minor ? f.guardianName : undefined, guardianContact: minor ? f.guardianContact : undefined, guardianConsent: minor ? f.guardianConsent : undefined };
      setDone(await api("/people/members", "POST", body));
    } catch (e) { setError(errText(e)); }
  }

  if (done) return (<div className="card"><h1>Registered</h1>
    <p><strong>{done.fullName}</strong> is now member <strong>{done.memberCode}</strong>.</p>
    <p>Hand over the login: Member ID, phone or email, with password <strong>{done.defaultPassword}</strong>. It must be changed at first login.</p>
    <p className="mute">Enrol fingerprint and face on the device with the device user ID, if not done yet.</p>
    <p><Link href={`/staff/members/${done.id}`}><button>Open profile and start a membership</button></Link></p></div>);

  const next1 = f.fullName.length >= 2 && f.phone.replace(/\D/g, "").length >= 10 && f.dob && !clashes.length && (!minor || (f.guardianName && f.guardianContact));
  const next2 = f.biometricConsent && (!minor || f.guardianConsent);
  return (<div className="card">
    <h1>Register client <span className="mute">step {step} of 3</span></h1>
    {step === 1 && (<>
      <div className="row">
        <div><label>Full name</label><input value={f.fullName} onChange={set("fullName")} /></div>
        <div><label>Phone</label><input value={f.phone} onChange={set("phone")} inputMode="tel" /></div>
        <div><label>Email (optional)</label><input value={f.email} onChange={set("email")} /></div>
        <div><label>Date of birth</label><input type="date" value={f.dob} onChange={set("dob")} /></div>
        <div><label>Gender (optional)</label><input value={f.gender} onChange={set("gender")} /></div>
        <div><label>Emergency contact (optional)</label><input value={f.emergencyContact} onChange={set("emergencyContact")} /></div>
      </div>
      {minor && <div className="row"><div><label>Guardian name</label><input value={f.guardianName} onChange={set("guardianName")} /></div>
        <div><label>Guardian contact</label><input value={f.guardianContact} onChange={set("guardianContact")} /></div></div>}
      {clashes.map((c) => (<p key={c.field + c.personId} className="err">{c.field} already belongs to {c.fullName} {c.memberCode ? `(${c.memberCode})` : ""}
        {c.status === "archived" ? " (archived, restore that account instead)" : ""} <Link href={`/staff/members/${c.personId}`}>Open</Link></p>))}
      <p><button disabled={!next1} onClick={() => setStep(2)}>Next</button></p></>)}
    {step === 2 && (<>
      <label className="check"><input type="checkbox" checked={f.biometricConsent} onChange={set("biometricConsent")} />The client agrees to fingerprint and face data being used for gym entry</label>
      {minor && <label className="check"><input type="checkbox" checked={f.guardianConsent} onChange={set("guardianConsent")} />The guardian also agrees (client is under 18)</label>}
      <p><button className="ghost" onClick={() => setStep(1)}>Back</button>{" "}<button disabled={!next2} onClick={() => setStep(3)}>Next</button></p></>)}
    {step === 3 && (<>
      <label>Device user ID (optional now, can be added later)</label><input value={f.deviceUserId} onChange={set("deviceUserId")} />
      <p className="mute">Use the same ID when enrolling fingerprint and face on the entrance device.</p>
      {clashes.filter((c) => c.field === "deviceUserId").map((c) => <p key={c.personId} className="err">That device ID belongs to {c.fullName}</p>)}
      {error && <p className="err">{error}</p>}
      <p><button className="ghost" onClick={() => setStep(2)}>Back</button>{" "}<button disabled={clashes.length > 0} onClick={submit}>Register</button></p></>)}
  </div>);
}
