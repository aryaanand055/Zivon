"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "../../lib/api";

export default function Forgot() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");

  async function run(fn: () => Promise<void>) {
    setError("");
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  }
  return (
    <div className="t-dark" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><main style={{ width: "100%" }}><div className="card narrow">
      <h1>Reset password</h1>
      {step === 1 && (<form onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/auth/forgot", "POST", { identifier }); setStep(2); }); }}>
        <label htmlFor="id">Phone, email or Member ID</label>
        <input id="id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <p className="mute">If the account has an email address, we send a 6-digit code to it.</p>
        <p><button>Send code</button></p></form>)}
      {step === 2 && (<form onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/auth/reset", "POST", { identifier, code, newPassword: pw }); setStep(3); }); }}>
        <label htmlFor="code">6-digit code</label>
        <input id="code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required />
        <label htmlFor="pw">New password</label>
        <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
        <p className="mute">At least 8 characters, with a letter and a number.</p>
        <p><button>Set password</button></p></form>)}
      {step === 3 && <p className="ok">Password changed. You can log in now.</p>}
      {error && <p className="err">{error}</p>}
      <p className="mute"><Link href="/login">Back to login</Link></p>
    </div></main></div>
  );
}
