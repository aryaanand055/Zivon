"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { UserCtx } from "../../lib/user-context";

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [u, setU] = useState<SessionUser | null>(null);
  useEffect(() => {
    me().then((x) => {
      if (x.mustChangePassword) router.replace("/change-password");
      else if (x.role === "MEMBER") router.replace("/member");
      else setU(x);
    }).catch(() => router.replace("/login"));
  }, [router]);
  if (!u) return <main><p className="mute">Loading…</p></main>;
  return (
    <UserCtx.Provider value={u}>
      <nav>
        <strong>Zivon</strong>
        <Link href="/staff/members">Members</Link>
        <Link href="/staff/packages">Packages</Link>
        {u.role === "ADMIN" && <Link href="/staff/payments">Payments</Link>}
        <Link href="/staff/settings">Settings</Link>
        <span className="sp" />
        <span className="mute">{u.fullName} · {u.role.toLowerCase()}</span>
        <button className="ghost" onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}>Log out</button>
      </nav>
      <main>{children}</main>
    </UserCtx.Provider>
  );
}
