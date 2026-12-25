"use client";
import { useTableLabels } from "../../lib/table-labels";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { Cursor } from "../../components/cursor";
import { DiskMenu } from "../../components/disk-menu";
import { MemberDock } from "../../components/member-dock";
import { Bar } from "../../components/skeleton";
import { Ic } from "../../components/nav-icons";
import { useTabTitle } from "../../lib/title";
import { UserCtx } from "../../lib/user-context";

type L = { href: string; label: string; icon: string; admin?: boolean };
const GROUPS: { title: string; icon: string; links: L[] }[] = [
  { title: "Reception", icon: "desk", links: [{ href: "/staff", label: "Today", icon: "today" }, { href: "/staff/members", label: "Members", icon: "members" }, { href: "/staff/attendance", label: "Check-ins", icon: "attendance", admin: true }] },
  { title: "Sales", icon: "money", links: [{ href: "/staff/payments/new", label: "Add receipt", icon: "money" }, { href: "/staff/payments", label: "Payments", icon: "payments", admin: true }, { href: "/staff/balances", label: "Unpaid balances", icon: "reports", admin: true }, { href: "/staff/packages", label: "Membership plans", icon: "packages" }, { href: "/staff/merch", label: "Shop", icon: "merch", admin: true }] },
  { title: "Engagement", icon: "community", links: [{ href: "/staff/announcements", label: "Announcements", icon: "announce", admin: true }, { href: "/staff/challenges", label: "Challenges", icon: "challenges", admin: true }, { href: "/staff/rewards", label: "Reward rules", icon: "rewards", admin: true }, { href: "/staff/store", label: "Rewards store", icon: "store", admin: true }] },
  { title: "Studio admin", icon: "studio", links: [{ href: "/staff/reports", label: "Reports", icon: "reports", admin: true }, { href: "/staff/team", label: "Staff", icon: "team", admin: true }, { href: "/staff/settings", label: "Studio settings", icon: "settings" }, { href: "/staff/simulator", label: "Scan simulator", icon: "attendance", admin: true }] },
];
const LINKS = GROUPS.flatMap((g) => g.links);

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [u, setU] = useState<SessionUser | null>(null);
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<number | null>(null);
  const closeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    me().then((x) => {
      if (x.mustChangePassword) router.replace("/change-password");
      else if (x.role === "MEMBER") router.replace("/member");
      else setU(x);
    }).catch(() => router.replace("/login"));
  }, [router]);
  useEffect(() => { setOpen(false); setCat(null); }, [path]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setCat(null); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  useTabTitle(path, LINKS.map((l) => [l.href, l.label] as [string, string]), "Staff");
  const show = () => { clearTimeout(closeT.current); setOpen(true); };
  const hide = (ms = 650) => { clearTimeout(closeT.current); closeT.current = setTimeout(() => { setOpen(false); setCat(null); }, ms); };
  const mainRef = useRef<HTMLElement>(null);
  useTableLabels(mainRef, !!u);
  if (!u) return (<div className="shell t-light"><main><div className="page-head"><Bar w={240} h={40} /></div><Bar h={14} mt={12} /><Bar w="70%" mt={12} /><Bar w="55%" mt={12} /></main></div>);
  const signOut = async () => { await api("/auth/logout", "POST"); router.replace("/login"); };
  const current = (href: string) => (href === "/staff" ? path === "/staff" : href === "/staff/payments" ? path === href : path.startsWith(href));
  return (
    <UserCtx.Provider value={u}>
      <div className="shell t-light">
        <Cursor />
        <div className={"scrim" + (open ? " on" : "")} onClick={() => setOpen(false)} />
        <DiskMenu isCurrent={current} onOpenChange={setOpen}
          groups={GROUPS.map((g) => ({ title: g.title, links: g.links.filter((l) => !l.admin || u.role === "ADMIN").map((l) => ({ href: l.href, label: l.label })) })).filter((g) => g.links.length > 0)} />
        <div className="staff-dock"><MemberDock grouped path={path} unread={0} onLogout={signOut}
          groups={GROUPS.map((g) => ({ title: g.title, items: g.links.filter((l) => !l.admin || u.role === "ADMIN").map((l) => ({ href: l.href, label: l.label, icon: l.icon, match: (x: string) => current(l.href) && x === path })) })).filter((g) => g.items.length > 0)} /></div>
        <div className="sess"><span>{u.fullName}</span><button type="button" className="ghost small" onClick={signOut}>Sign out</button></div>
        <main ref={mainRef}><div key={path} className="page-in">{children}</div></main>
      </div>
    </UserCtx.Provider>
  );
}
