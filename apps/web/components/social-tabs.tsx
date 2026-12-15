"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [["/member/leaderboard", "Leaderboard"], ["/member/friends", "Friends"], ["/member/challenges", "Challenges"]];
/** Sub-navigation shared by the three social pages. */
export function SocialTabs() {
  const path = usePathname();
  return (<nav className="m-subnav" aria-label="Friends and challenges">
    {TABS.map(([href, label]) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</Link>)}
  </nav>);
}
