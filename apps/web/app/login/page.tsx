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

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { user } = await api<{ user: SessionUser }>("/auth/login", "POST", { identifier, password });
      router.replace(user.mustChangePassword ? "/change-password" : home(user));
    } catch (err) {
      if (err instanceof ApiError && err.code === "ACCOUNT_UNAVAILABLE") router.replace("/unavailable");
      else setError(err instanceof Error ? err.message : "Login failed");
    } finally { setBusy(false); }
  }
  return (
    <main><form className="card narrow" onSubmit={submit}>
      <h1>Zivon login</h1>
      <label htmlFor="id">Phone, email or Member ID</label>
      <input id="id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required />
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      {error && <p className="err">{error}</p>}
      <p><button disabled={busy}>Log in</button></p>
      <p className="mute"><Link href="/forgot">Forgot password?</Link></p>
    </form></main>
  );
}
