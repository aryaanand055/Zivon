import Link from "next/link";
import "../landing.css";
import { STUDIO } from "../../components/landing/content";

export const metadata = {
  title: { absolute: "Privacy policy | Zivon Fitness" },
  robots: { index: true, follow: true },
  description: "What Zivon Fitness collects about members and visitors, why, and how to ask us to change or remove it.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <div className="lp t-dark plain-page">
      <header className="lp-nav solid"><Link className="mark" href="/">Zivon</Link><Link className="login" href="/login">Log in</Link></header>
      <main className="doc" id="content">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Privacy policy</span></nav>
        <h1>Privacy policy</h1>
        <p className="lede">Last updated 15 December 2026. This is a plain-language summary of how {STUDIO.name} handles your information.</p>

        <h2>What we collect</h2>
        <ul>
          <li><b>Visitors to this website:</b> we use Google Tag Manager on the public home page to count visits and see which pages are used. It may set cookies. The member and staff areas are not tracked.</li>
          <li><b>Members:</b> name, phone, email, membership and payment records, gym attendance, and optional body measurements you or your trainer record.</li>
          <li><b>Biometrics:</b> with your consent at sign-up, a fingerprint or face template is stored on the door device so you can check in. It is used only for entry.</li>
        </ul>

        <h2>How we use it</h2>
        <p>To run your membership, record visits, issue receipts, send membership emails, and show your character on the studio screen if you opt in. We do not sell your information or use it for advertising.</p>

        <h2>Who can see it</h2>
        <p>Studio staff, limited to what their role needs. Trainers do not see payment history. Other members see only what you choose to share.</p>

        <h2>Keeping and deleting</h2>
        <p>If you ask us to delete your account, we archive your data and block login. Nothing is erased, so a returning member keeps their history. Payment records are kept as accounting rules require.</p>

        <h2>Your choices</h2>
        <p>You can edit your phone and email in the member area, and ask us to correct or archive anything else. Call <a href={STUDIO.phones[0].href}>{STUDIO.phones[0].label}</a> or write to <a href={"mailto:" + STUDIO.emails[0]}>{STUDIO.emails[0]}</a>.</p>
        <p className="mute-note">This summary should be reviewed by the studio before it is relied on.</p>
      </main>
    </div>
  );
}
