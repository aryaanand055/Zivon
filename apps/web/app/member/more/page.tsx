"use client";
import Link from "next/link";

const LINKS = [
  ["/member/character", "Character", "Your look, outfits and entrance"],
  ["/member/membership", "Membership", "Balance, receipts and plans"], ["/member/achievements", "Achievements", "What you've earned and what's next"],
  ["/member/body", "Body", "Measurements, charts and goals"], ["/member/notifications", "Alerts", "Notices and email settings"],
  ["/member/profile", "Profile", "Contact details, privacy and help"],
];
export default function More() {
  return (<>
    <div className="page-head"><h1>More</h1></div>
    <div className="card"><ul className="m-list">{LINKS.map(([href, name, hint]) => (<li key={href}><Link href={href} className="t" style={{ display: "block" }}>{name}</Link><span className="mute">{hint}</span></li>))}</ul></div>
  </>);
}
