import Link from "next/link";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <div className="t-dark"><div className="notfound">
      <div className="code">404</div>
      <h1>We couldn't find that page</h1>
      <p className="mute">The link may be old or mistyped. Your membership and visits are safe.</p>
      <Link className="btn" href="/">Back to Zivon</Link>
    </div></div>);
}
