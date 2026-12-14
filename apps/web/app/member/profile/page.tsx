"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDate } from "../../../lib/member";

interface Prof { fullName: string; memberCode: string; phone: string; email: string | null; dob: string | null; memberSince: string;
  privacy: Record<"profilePrivate" | "showNameOnScreen" | "leaderboardVisible" | "attendanceVisibleToFriends" | "measurementsVisibleToFriends", boolean> }
interface Studio { name: string; phone: string; address: string }
const PRIVACY: { key: keyof Prof["privacy"]; label: string; hint: string }[] = [
  { key: "showNameOnScreen", label: "Show my name on the gym screen", hint: "Off by default. Without it you appear as a character with no name." },
  { key: "leaderboardVisible", label: "Show me on leaderboards", hint: "Turn off to stay out of the weekly and monthly rankings." },
  { key: "profilePrivate", label: "Private profile", hint: "Other members can't find you by name." },
  { key: "attendanceVisibleToFriends", label: "Friends can see my visits", hint: "" },
  { key: "measurementsVisibleToFriends", label: "Friends can see my body measurements", hint: "" },
];

export default function ProfilePage() {
  const router = useRouter();
  const [p, setP] = useState<Prof | null>(null);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [phone, setPhone] = useState(""); const [email, setEmail] = useState("");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [del, setDel] = useState(false); const [pw, setPw] = useState("");
  useEffect(() => { Promise.all([api<Prof>("/me/profile"), api("/me/studio")]).then(([x, s]) => { setP(x); setPhone(x.phone); setEmail(x.email ?? ""); setStudio(s); }).catch((e) => setErr(errText(e))); }, []);
  const run = async (fn: () => Promise<void>, ok: string) => { setErr(""); setMsg(""); try { await fn(); setMsg(ok); } catch (e) { setErr(errText(e)); } };
  if (!p) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const saveContact = () => run(async () => {
    const r = await api("/people/me/contact", "PATCH", { phone: phone.trim(), email: email.trim() === "" ? null : email.trim() });
    setP({ ...p, phone: r.phone, email: r.email });
  }, "Contact details saved");
  const setPrivacy = (key: keyof Prof["privacy"]) => run(async () => { const privacy = await api("/me/privacy", "PATCH", { [key]: !p.privacy[key] }); setP({ ...p, privacy }); }, "Saved");
  const changed = phone !== p.phone || email !== (p.email ?? "");
  return (<>
    <div className="page-head"><h1>Profile</h1></div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    <div className="m-split">
      <div>
        <div className="card">
          <h2>{p.fullName}</h2>
          <p className="mute">{p.memberCode} · member since {fmtDate(p.memberSince)}{p.dob ? ` · born ${fmtDate(p.dob)}` : ""}</p>
          <label htmlFor="ph">Phone</label><input id="ph" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <label htmlFor="em">Email</label><input id="em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="mute">You can log in with your phone, email or member ID. Changes are recorded.</p>
          <button onClick={saveContact} disabled={!changed}>Save contact details</button>
          <p className="mute" style={{ marginTop: 14 }}>To change your name or date of birth, ask at the front desk. <a href="/change-password">Change password</a></p>
        </div>
        <div className="card">
          <h2>Help and support</h2>
          {studio && (<p><strong>{studio.name}</strong><br />{studio.address}{studio.address && <br />}{studio.phone && <>Call {studio.phone}</>}</p>)}
          <p className="mute">The front desk handles payments, renewals, pauses and any problems with check-in.</p>
        </div>
      </div>
      <div>
        <div className="card">
          <h2>Privacy</h2>
          {PRIVACY.map((x) => (<div className="m-toggle" key={x.key}><label htmlFor={x.key}>{x.label}{x.hint && <small>{x.hint}</small>}</label>
            <input id={x.key} type="checkbox" checked={p.privacy[x.key]} onChange={() => setPrivacy(x.key)} /></div>))}
        </div>
        <div className="card">
          <h2>Delete my account</h2>
          <p className="mute">Your account is closed and you can no longer log in. Your records are kept, and the front desk can reopen your account later.</p>
          {!del ? <button className="ghost" style={{ color: "var(--bad)", borderColor: "var(--bad)" }} onClick={() => setDel(true)}>Delete my account</button> : (<>
            <label htmlFor="dpw">Enter your password to confirm</label><input id="dpw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="danger" disabled={!pw} onClick={() => run(async () => { await api("/me/request-deletion", "POST", { password: pw }); router.replace("/login"); }, "")}>Close my account</button>
              <button className="ghost" onClick={() => { setDel(false); setPw(""); }}>Keep my account</button></div></>)}
        </div>
      </div>
    </div>
  </>);
}
