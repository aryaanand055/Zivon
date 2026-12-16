"use client";
import { useEffect, useState } from "react";
import { REVIEWS } from "./content";

const WORDS = 24;
const trim = (t: string) => { const w = t.split(/\s+/); return w.length <= WORDS ? t : w.slice(0, WORDS).join(" ").replace(/[,.;:\s]+$/, "") + "…"; };

/** Two Google reviews at a time, set as pull quotes; the pair changes every few seconds (and on a click of the dots). */
export function Quotes() {
  const pairs = Math.ceil(REVIEWS.length / 2), [i, setI] = useState(0), [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % pairs), 7000);
    return () => clearInterval(t);
  }, [hold, pairs]);
  const show = [REVIEWS[(i * 2) % REVIEWS.length], REVIEWS[(i * 2 + 1) % REVIEWS.length]];
  return (
    <div className="quotes" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <div className="q-pair" key={i} aria-live="off">
        {show.map((r, k) => (
          <figure key={r.name + k + i} style={{ animationDelay: k * 0.18 + "s" }}>
            <span className="q-mark" aria-hidden="true">&ldquo;</span>
            <blockquote><p>{trim(r.text)}</p></blockquote>
            <figcaption>{r.name}{r.when ? ` · ${r.when}` : ""} · Google review</figcaption>
          </figure>
        ))}
      </div>
      <div className="q-dots" role="tablist" aria-label="Reviews">
        {Array.from({ length: pairs }, (_, n) => <button key={n} role="tab" aria-selected={n === i} aria-label={"Reviews " + (n + 1)} className={n === i ? "on" : ""} onClick={() => setI(n)} />)}
      </div>
    </div>
  );
}
