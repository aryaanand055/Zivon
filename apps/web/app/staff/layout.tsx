"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { Bar } from "../../components/skeleton";
import { Ic } from "../../components/nav-icons";
import { useTabTitle } from "../../lib/title";
import { UserCtx } from "../../lib/user-context";

type L = { href: string; label: string; icon: string; admin?: boolean };
const GROUPS: { title: string; icon: string; links: L[] }[] = [
  { title: "Front desk", icon: "desk", links: [{ href: "/staff", label: "Today", icon: "today" }, { href: "/staff/members", label: "Members", icon: "members" }, { href: "/staff/attendance", label: "Attendance", icon: "attendance", admin: true }] },
  { title: "Money", icon: "money", links: [{ href: "/staff/payments", label: "Payments", icon: "payments", admin: true }, { href: "/staff/balances", label: "Balances due", icon: "reports", admin: true }, { href: "/staff/packages", label: "Packages", icon: "packages" }, { href: "/staff/merch", label: "Merchandise", icon: "merch", admin: true }, { href: "/staff/reports", label: "Reports", icon: "reports", admin: true }] },
  { title: "Community", icon: "community", links: [{ href: "/staff/announcements", label: "Announcements", icon: "announce", admin: true }, { href: "/staff/rewards", label: "Rewards", icon: "rewards", admin: true }, { href: "/staff/store", label: "Digital store", icon: "store", admin: true }, { href: "/staff/challenges", label: "Challenges", icon: "challenges", admin: true }] },
  { title: "Studio", icon: "studio", links: [{ href: "/staff/team", label: "Team", icon: "team", admin: true }, { href: "/staff/settings", label: "Settings", icon: "settings" }] },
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
        <button type="button" className={"menu-tab" + (open ? " shut" : "")} onClick={show} aria-expanded={open} aria-controls="staff-menu"><i />Menu</button>
        <div className={"scrim" + (open ? " on" : "")} onClick={() => setOpen(false)} />
        <aside id="staff-menu" className={"side" + (open ? " open" : "")} onMouseEnter={show} onMouseLeave={() => hide()} onFocus={show} onBlur={() => hide(120)}>
          <div className="brand"><b>Z</b><span className="lbl">ivon</span></div>
          <nav className="side-nav" aria-label="Staff">
            {(() => { let i = 0; return GROUPS.map((g) => {
              const links = g.links.filter((l) => !l.admin || u.role === "ADMIN");
              return links.length === 0 ? null : (
                <div className="nav-group" key={g.title}>
                  <h4 className="gh"><span className="gi"><Ic n={g.icon} size={15} /></span><span className="lbl" style={{ ["--i" as string]: i++ }}>{g.title}</span></h4>
                  {links.map((l) => <Link key={l.href} href={l.href} title={l.label} aria-current={current(l.href) ? "page" : undefined}>
                    <span className="gi" style={{ ["--i" as string]: i }}><Ic n={l.icon} /></span><span className="lbl" style={{ ["--i" as string]: i++ }}>{l.label}</span></Link>)}
                </div>); }); })()}
            <Glide />
          </nav>
          <div className="who">
            <div className="who-row"><span className="gi av">{u.fullName.slice(0, 1)}</span><span className="lbl"><strong>{u.fullName}</strong>{u.role === "ADMIN" ? "Admin" : "Trainer"}</span></div>
            <button type="button" className="out" title="Log out" onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}><span className="gi"><Ic n="logout" /></span><span className="lbl">Log out</span></button>
          </div>
        </aside>
        <main><div key={path} className="page-in">{children}</div></main>
      </div>
    </UserCtx.Provider>
  );
}
