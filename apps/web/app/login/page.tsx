"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, home, SessionUser } from "../../lib/api";

export default function Login() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { user } = await api<{ user: SessionUser }>("/auth/login", "POST", { identifier, password, remember });
      router.replace(user.mustChangePassword ? "/change-password" : home(user));
    } catch (err) {
      if (err instanceof ApiError && err.code === "ACCOUNT_UNAVAILABLE") router.replace("/unavailable");
      else setError(err instanceof Error ? err.message : "Login failed");
    } finally { setBusy(false); }
  }
  return (
    <div className="auth t-dark">
      <section className="stage" aria-hidden="true">
        <svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#e8cd83" strokeOpacity=".16" strokeWidth="1.5">
          <circle cx="620" cy="800" r="420" /><circle cx="620" cy="800" r="250" stroke="#e8cd83" strokeOpacity=".45" />
          <path d="M0 520H260M0 560H260M0 600H260" /><path d="M260 480V640" />
        </svg>
        <div className="mark">Zivon</div>
        <div><div className="line">Show up. <em>Level up.</em></div><p className="sub">Your membership, visits and rewards in one place.</p></div>
      </section>
      <main className="pane">
        <form onSubmit={submit}>
          <h1>Log in</h1>
          <p className="mute">Use your phone, email or Member ID.</p>
          <div className="fld">
            <input id="id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" placeholder=" " required />
            <label htmlFor="id">Phone, email or Member ID</label>
          </div>
          <div className="fld">
            <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder=" " required />
            <label htmlFor="pw">Password</label>
          </div>
          <p className="mute hint">First time? Your password is ZIVON followed by the last 4 digits of your phone number, like ZIVON1234. You will be asked to change it.</p>
          <label className="remember"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span className="box" aria-hidden="true" />Remember me</label>
          {error && <p className="err" role="alert">{error}</p>}
          <p><button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button></p>
          <p className="mute"><Link href="/forgot">Forgot password?</Link></p>
        </form>
      </main>
    </div>
  );
}
