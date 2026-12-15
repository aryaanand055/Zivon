"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, me, SessionUser } from "../../lib/api";
import { UserCtx } from "../../lib/user-context";

const LINKS = [
  { href: "/member", label: "Home" }, { href: "/member/visits", label: "Visits" }, { href: "/member/rewards", label: "Rewards" }, { href: "/member/character", label: "Character", wide: true }, { href: "/member/friends", label: "Friends" },
  { href: "/member/membership", label: "Membership", wide: true }, { href: "/member/body", label: "Body", wide: true }, { href: "/member/profile", label: "Profile", wide: true },
  { href: "/member/more", label: "More", narrow: true },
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
  if (!u) return <main><p className="mute">Loading…</p></main>;
  const social = ["/member/friends", "/member/leaderboard", "/member/challenges"];
  const current = (href: string) => (href === "/member" ? path === "/member" : href === "/member/friends" ? social.some((m) => path.startsWith(m)) : path.startsWith(href));
  const more = ["/member/more", "/member/character", "/member/wardrobe", "/member/membership", "/member/body", "/member/profile", "/member/achievements", "/member/notifications"];
  const isCur = (l: (typeof LINKS)[number]) => (l.href === "/member/more" ? more.some((m) => path.startsWith(m)) : current(l.href));
  const links = (wide: boolean) => LINKS.filter((l) => (wide ? !("narrow" in l) : !("wide" in l))).map((l) => <Link key={l.href} href={l.href} aria-current={isCur(l) ? "page" : undefined}>{l.label}</Link>);
  return (
    <UserCtx.Provider value={u}>
      <div className="m-shell">
        <header className="m-top"><div className="in">
          <Link className="brand" href="/member">Zivon</Link>
          <nav aria-label="Main">{links(true)}</nav>
          <span className="spacer" />
          <Link className="m-bell" href="/member/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>Alerts{unread > 0 && <b>{unread}</b>}</Link>
          <button className="ghost small" style={{ color: "#dfe5ea", borderColor: "#3a424d" }} onClick={async () => { await api("/auth/logout", "POST"); router.replace("/login"); }}>Log out</button>
        </div></header>
        <main className="m-main">{children}</main>
        <nav className="m-tabs" aria-label="Main">{links(false)}</nav>
      </div>
    </UserCtx.Provider>
  );
}
