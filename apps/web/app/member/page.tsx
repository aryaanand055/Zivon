"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";

// Placeholder: the member site (home, attendance, membership) arrives in Phase 4.
export default function Member() {
  const router = useRouter();
  const [u, setU] = useState<SessionUser | null>(null);
  useEffect(() => { me().then((x) => (x.role === "MEMBER" ? setU(x) : router.replace("/staff"))).catch(() => router.replace("/login")); }, [router]);
  if (!u) return <main><p className="mute">Loading…</p></main>;
  return (<main><div className="card"><h1>Welcome, {u.fullName}</h1>
    <p>Your member area is coming soon.</p>
    <button className="ghost" onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}>Log out</button></div></main>);
}
