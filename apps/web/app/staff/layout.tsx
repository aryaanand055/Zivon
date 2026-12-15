"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { useTabTitle } from "../../lib/title";
import { UserCtx } from "../../lib/user-context";

const LINKS: { href: string; label: string; admin?: boolean }[] = [
  { href: "/staff", label: "Today" },
  { href: "/staff/members", label: "Members" },
  { href: "/staff/attendance", label: "Attendance", admin: true },
  { href: "/staff/payments", label: "Payments", admin: true },
  { href: "/staff/reports", label: "Reports", admin: true },
  { href: "/staff/team", label: "Team", admin: true },
  { href: "/staff/announcements", label: "Announcements", admin: true },
  { href: "/staff/rewards", label: "Rewards", admin: true },
  { href: "/staff/store", label: "Digital store", admin: true },
  { href: "/staff/challenges", label: "Challenges", admin: true },
  { href: "/staff/merch", label: "Merchandise", admin: true },
  { href: "/staff/packages", label: "Packages" },
  { href: "/staff/settings", label: "Settings" },
];

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [u, setU] = useState<SessionUser | null>(null);
  useEffect(() => {
    me().then((x) => {
      if (x.mustChangePassword) router.replace("/change-password");
      else if (x.role === "MEMBER") router.replace("/member");
      else setU(x);
    }).catch(() => router.replace("/login"));
  }, [router]);
  // On phones the section strip scrolls sideways; keep the current section in view.
  useEffect(() => { document.querySelector('.side-nav [aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, [path, u]);
  useTabTitle(path, LINKS.map((l) => [l.href, l.label] as [string, string]), "Staff");
  if (!u) return <main><p className="mute">Loading…</p></main>;
  const current = (href: string) => (href === "/staff" ? path === "/staff" : path.startsWith(href));
  return (
    <UserCtx.Provider value={u}>
      <div className="shell t-light">
        <aside className="side">
          <div className="brand">Zivon</div>
          <nav className="side-nav" aria-label="Staff">
            {LINKS.filter((l) => !l.admin || u.role === "ADMIN").map((l) => (
              <Link key={l.href} href={l.href} aria-current={current(l.href) ? "page" : undefined}>{l.label}</Link>
            ))}
            <Glide />
          </nav>
          <div className="who">
            <strong>{u.fullName}</strong>{u.role === "ADMIN" ? "Admin" : "Trainer"}
            <button className="ghost small" onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}>Log out</button>
          </div>
        </aside>
        <main><div key={path} className="page-in">{children}</div></main>
      </div>
    </UserCtx.Provider>
  );
}
