"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="t-dark"><div className="notfound">
      <div className="code">Oops</div>
      <h1>Something went wrong on our side</h1>
      <p className="mute">Try again. If it keeps happening, tell the front desk.</p>
      <button onClick={reset}>Try again</button>
    </div></div>);
}
