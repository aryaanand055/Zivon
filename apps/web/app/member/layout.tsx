"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { Glide } from "../../components/glide";
import { DockGroup, MemberDock } from "../../components/member-dock";
import { useTabTitle } from "../../lib/title";
import { UserCtx } from "../../lib/user-context";

const LINKS = [
  { href: "/member", label: "Home" }, { href: "/member/visits", label: "Visits" }, { href: "/member/rewards", label: "Rewards" },
  { href: "/member/character", label: "Character", wide: true }, { href: "/member/friends", label: "Friends" }, { href: "/member/more", label: "More" },
];

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [u, setU] = useState<SessionUser | null>(null);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    me().then((x) => {
      if (x.mustChangePassword) router.replace("/change-password");
      else if (x.role !== "MEMBER") router.replace("/staff");
      else setU(x);
    }).catch(() => router.replace("/login"));
  }, [router]);
  useEffect(() => { if (u) api("/me/notifications").then((n) => setUnread(n.unread)).catch(() => {}); }, [u, path]);
  useTabTitle(path, [...LINKS.map((l) => [l.href, l.label] as [string, string]), ["/member/membership", "Membership"], ["/member/body", "Body"], ["/member/profile", "Profile"], ["/member/notifications", "Alerts"], ["/member/achievements", "Achievements"], ["/member/wardrobe", "Character"], ["/member/leaderboard", "Friends"], ["/member/challenges", "Friends"], ["/member/merch", "Merchandise"], ["/member/orders", "Orders"]], "Member");
  useEffect(() => { document.documentElement.classList.add("dark-root"); return () => document.documentElement.classList.remove("dark-root"); }, []);
  if (!u) return <div className="t-dark" style={{ minHeight: "100vh" }}><main><div className="skel" style={{ height: 320, borderRadius: 28 }} /></main></div>;
  const social = ["/member/friends", "/member/leaderboard", "/member/challenges"];
  const current = (href: string) => (href === "/member" ? path === "/member" : href === "/member/friends" ? social.some((m) => path.startsWith(m)) : path.startsWith(href));
  const more = ["/member/more", "/member/character", "/member/wardrobe", "/member/membership", "/member/body", "/member/profile", "/member/achievements", "/member/notifications"];
  const isCur = (l: (typeof LINKS)[number], wide = false) => (l.href === "/member/more" ? more.filter((m) => !(wide && m === "/member/character")).some((m) => path.startsWith(m)) : current(l.href));
  const startsWith = (...p: string[]) => (x: string) => p.some((q) => x.startsWith(q));
  const groups: DockGroup[] = [
    { title: "Train", items: [
      { href: "/member", label: "Home", hint: "Your character and month", match: (x) => x === "/member" },
      { href: "/member/visits", label: "Visits", hint: "Every session you've logged", match: startsWith("/member/visits") },
      { href: "/member/body", label: "Body", hint: "Measurements and goals", match: startsWith("/member/body") },
    ] },
    { title: "Play", items: [
      { href: "/member/rewards", label: "Rewards", hint: "Coins, XP and streak", match: startsWith("/member/rewards") },
      { href: "/member/character", label: "Character", hint: "Look, outfits, entrance", match: startsWith("/member/character", "/member/wardrobe") },
      { href: "/member/friends", label: "Friends", hint: "Leaderboard and challenges", match: startsWith(...social) },
      { href: "/member/achievements", label: "Achievements", hint: "Earned and next up", match: startsWith("/member/achievements") },
    ] },
    { title: "Studio", items: [
      { href: "/member/membership", label: "Membership", hint: "Balance, receipts, plans", match: startsWith("/member/membership") },
      { href: "/member/merch", label: "Merchandise", hint: "Shop and redeem coins", match: startsWith("/member/merch") },
      { href: "/member/orders", label: "Orders", hint: "Your merchandise orders", match: startsWith("/member/orders") },
    ] },
    { title: "You", items: [
      { href: "/member/notifications", label: "Alerts", hint: "Notices and email settings", match: startsWith("/member/notifications") },
      { href: "/member/profile", label: "Profile", hint: "Contact details and privacy", match: startsWith("/member/profile", "/member/more") },
    ] },
  ];
  const logout = async () => { await api("/auth/logout", "POST"); router.replace("/login"); };
  const links = (wide: boolean) => LINKS.filter((l) => (wide ? true : !("wide" in l))).map((l) => <Link key={l.href} href={l.href} aria-current={isCur(l, wide) ? "page" : undefined}>{l.label}</Link>);
  return (
    <UserCtx.Provider value={u}>
      <div className="m-shell t-dark">
        <header className="m-top"><div className="in">
          <Link className="brand" href="/member">Zivon</Link>
          <nav aria-label="Main">{links(true)}<Glide /></nav>
          <span className="spacer" />
          <Link className="m-bell" href="/member/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>Alerts{unread > 0 && <b>{unread}</b>}</Link>
          <button className="ghost small" onClick={logout}>Log out</button>
        </div></header>
        <main className="m-main"><div key={path} className="page-in">{children}</div></main>
        <MemberDock groups={groups} path={path} unread={unread} onLogout={logout} />
      </div>
    </UserCtx.Provider>
  );
}
