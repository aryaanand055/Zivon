"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { Cursor } from "../../components/cursor";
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
  if (!u) return (<div className="shell t-light"><main><div className="page-head"><Bar w={240} h={40} /></div><Bar h={14} mt={12} /><Bar w="70%" mt={12} /><Bar w="55%" mt={12} /></main></div>);
  const current = (href: string) => (href === "/staff" ? path === "/staff" : path.startsWith(href));
  return (
    <UserCtx.Provider value={u}>
      <div className="shell t-light">
        <Cursor />
        <div className={"scrim" + (open ? " on" : "")} onClick={() => { setOpen(false); setCat(null); }} />
        <nav className={"fan" + (open ? " open" : "")} aria-label="Staff" onMouseEnter={show} onMouseLeave={() => hide()} onFocus={show} onBlur={() => hide(160)}>
          <button type="button" className="hub" aria-expanded={open} onClick={() => (open ? (setOpen(false), setCat(null)) : show())}><span>Menu</span></button>
          {(() => { const R = 200, ang = [8, 29, 50, 72]; let vis = -1;
            return GROUPS.map((g) => {
              const links = g.links.filter((l) => !l.admin || u.role === "ADMIN");
              if (links.length === 0) return null; vis++; const k = vis;
              const x = Math.round(R * Math.cos((ang[k] * Math.PI) / 180)), y = Math.round(R * Math.sin((ang[k] * Math.PI) / 180));
              const here = links.some((l) => current(l.href));
              return (
                <div key={g.title} className={"fnode" + (cat === k ? " hot" : "") + (here ? " here" : "")} style={{ ["--x" as string]: `${x}px`, ["--y" as string]: `${y}px`, ["--k" as string]: k }}
                  onMouseEnter={() => setCat(k)}>
                  <button type="button" className="cat" onClick={() => setCat(cat === k ? null : k)}><Ic n={g.icon} size={15} /><span>{g.title}</span></button>
                  <div className="pages">{links.map((l, j) => (
                    <Link key={l.href} href={l.href} style={{ ["--j" as string]: j }} aria-current={current(l.href) ? "page" : undefined}><Ic n={l.icon} size={15} /><span>{l.label}</span></Link>))}</div>
                </div>); }); })()}
          <div className="fnode who" style={{ ["--x" as string]: "46px", ["--y" as string]: "250px", ["--k" as string]: 4 }}>
            <button type="button" className="cat" title="Log out" onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}><span className="av">{u.fullName.slice(0, 1)}</span><span>{u.fullName.split(" ")[0]} · Log out</span></button>
          </div>
        </nav>
        <main><div key={path} className="page-in">{children}</div></main>
      </div>
    </UserCtx.Provider>
  );
}
