"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, home, SessionUser } from "../../lib/api";

export default function ChangePassword() {
  const router = useRouter();
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [again, setAgain] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (next !== again) return setError("New passwords don't match");
    try {
      const { user } = await api<{ user: SessionUser }>("/auth/change-password", "POST", { currentPassword: cur, newPassword: next });
      router.replace(home(user));
    } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
  }
  return (
    <div className="t-dark" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><main style={{ width: "100%" }}><form className="card narrow" onSubmit={submit}>
      <h1>Choose a new password</h1>
      <p className="mute">You must change your password before continuing.</p>
      <label htmlFor="c">Current password</label><input id="c" type="password" value={cur} onChange={(e) => setCur(e.target.value)} required />
      <label htmlFor="n">New password</label><input id="n" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
      <label htmlFor="a">Confirm new password</label><input id="a" type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
      <p className="mute">At least 8 characters, with a letter and a number.</p>
      {error && <p className="err">{error}</p>}
      <p><button>Save</button></p>
    </form></main></div>
  );
}
