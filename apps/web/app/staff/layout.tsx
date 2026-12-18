"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { Bar } from "../../components/skeleton";
import { useTabTitle } from "../../lib/title";
import { UserCtx } from "../../lib/user-context";

type L = { href: string; label: string; admin?: boolean };
const GROUPS: { title: string; links: L[] }[] = [
  { title: "Front desk", links: [{ href: "/staff", label: "Today" }, { href: "/staff/members", label: "Members" }, { href: "/staff/attendance", label: "Attendance", admin: true }] },
  { title: "Money", links: [{ href: "/staff/payments", label: "Payments", admin: true }, { href: "/staff/packages", label: "Packages" }, { href: "/staff/merch", label: "Merchandise", admin: true }, { href: "/staff/reports", label: "Reports", admin: true }] },
  { title: "Community", links: [{ href: "/staff/announcements", label: "Announcements", admin: true }, { href: "/staff/rewards", label: "Rewards", admin: true }, { href: "/staff/store", label: "Digital store", admin: true }, { href: "/staff/challenges", label: "Challenges", admin: true }] },
  { title: "Studio", links: [{ href: "/staff/team", label: "Team", admin: true }, { href: "/staff/settings", label: "Settings" }] },
];
const LINKS = GROUPS.flatMap((g) => g.links);

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [u, setU] = useState<SessionUser | null>(null);
  const [open, setOpen] = useState(false);
  const closeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    me().then((x) => {
      if (x.mustChangePassword) router.replace("/change-password");
      else if (x.role === "MEMBER") router.replace("/member");
      else setU(x);
    }).catch(() => router.replace("/login"));
  }, [router]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  useTabTitle(path, LINKS.map((l) => [l.href, l.label] as [string, string]), "Staff");
  const show = () => { clearTimeout(closeT.current); setOpen(true); };
  const hide = (ms = 260) => { clearTimeout(closeT.current); closeT.current = setTimeout(() => setOpen(false), ms); };
  if (!u) return (<div className="shell t-light"><main><div className="page-head"><Bar w={240} h={40} /></div><Bar h={14} mt={12} /><Bar w="70%" mt={12} /><Bar w="55%" mt={12} /></main></div>);
  const current = (href: string) => (href === "/staff" ? path === "/staff" : path.startsWith(href));
  return (
    <UserCtx.Provider value={u}>
      <div className="shell t-light">
        <div className={"edge" + (open ? " gone" : "")} onMouseEnter={show} aria-hidden="true" />
        <button type="button" className={"menu-tab" + (open ? " shut" : "")} onClick={show} aria-expanded={open} aria-controls="staff-menu"><i />Menu</button>
        <div className={"scrim" + (open ? " on" : "")} onClick={() => setOpen(false)} />
        <aside id="staff-menu" className={"side" + (open ? " open" : "")} onMouseEnter={show} onMouseLeave={() => hide()} onFocus={show} onBlur={() => hide(120)}>
          <div className="brand">Zivon</div>
          <nav className="side-nav" aria-label="Staff">
            {GROUPS.map((g) => {
              const links = g.links.filter((l) => !l.admin || u.role === "ADMIN");
              return links.length === 0 ? null : (
                <div className="nav-group" key={g.title}>
                  <h4>{g.title}</h4>
                  {links.map((l) => <Link key={l.href} href={l.href} aria-current={current(l.href) ? "page" : undefined}>{l.label}</Link>)}
                </div>);
            })}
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
