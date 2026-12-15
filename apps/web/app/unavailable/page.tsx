import Link from "next/link";
export default function Unavailable() {
  return (<div className="t-dark" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><main style={{ width: "100%" }}><div className="card narrow"><h1>Account unavailable</h1>
    <p>Your account can't be used right now. Please contact the front desk.</p>
    <p><Link href="/login">Back to login</Link></p></div></main></div>);
}
