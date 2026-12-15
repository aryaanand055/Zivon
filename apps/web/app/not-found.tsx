import Link from "next/link";
import "./landing.css";
export const metadata = { title: "Page not found · Zivon Fitness", robots: { index: false } };
export default function NotFound() {
  return (
    <div className="lp t-dark plain-page">
      <main className="lost" id="content">
        <p className="eyebrow">Error 404</p>
        <h1>That page took a rest day.</h1>
        <p className="lede">The link may be old or mistyped. Head back to the studio, or sign in to your member area.</p>
        <div className="actions">
          <Link className="btn gold" href="/">Back to home</Link>
          <Link className="btn plain" href="/login">Member login</Link>
        </div>
      </main>
    </div>
  );
}
