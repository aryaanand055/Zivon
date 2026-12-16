"use client";
import { useEffect, useRef } from "react";

const LINES = [
  "Not a gym that sells you a number.",
  "A quiet room where people",
  "get steadily, visibly stronger.",
];
const TAIL = "Start where you are.";

/** A tall, spacious stretch of scroll. One sentence, set large; each word lights up as you pass through it. */
export function Manifesto({ stats }: { stats: { v: string; l: string; gold?: boolean }[] }) {
  const sec = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = sec.current; if (!el) return;
    const words = Array.from(el.querySelectorAll<HTMLElement>(".mw"));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { words.forEach((w) => w.style.setProperty("--l", "1")); el.style.setProperty("--tail", "1"); return; }
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), span = r.height - innerHeight;
      if (r.bottom < -50 || r.top > innerHeight + 50) return; // off screen: nothing to update
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, span)));
      const q = Math.min(1, p / 0.78); // the sentence completes first, then the closing line and numbers
      words.forEach((w, i) => { const a = Math.min(1, Math.max(0, (q * (words.length + 1)) - i)).toFixed(2); if (w.dataset.l !== a) { w.dataset.l = a; w.style.setProperty("--l", a); } });
      el.style.setProperty("--tail", String(Math.min(1, Math.max(0, (p - 0.72) / 0.2))));
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  let n = 0;
  return (
    <section id="welcome" className="mani" data-rk="1" ref={sec} aria-labelledby="h-welcome">
      <div className="mani-stick">
        <h2 id="h-welcome" className="mani-text">
          {LINES.map((ln, li) => (
            <span className="ml" key={li}>{ln.split(" ").map((w) => <span key={n}><span className="mw" key={n++} style={{ ["--l" as string]: 0 }}>{w}</span>{" "}</span>)}</span>
          ))}
        </h2>
        <p className="mani-tail">{TAIL}</p>
        <div className="mani-stats">{stats.map((s) => <div key={s.l}><b className={s.gold ? "gold" : ""}>{s.v}</b><span>{s.l}</span></div>)}</div>
        <i className="mani-bar" ref={bar as React.RefObject<HTMLElement>} aria-hidden="true" />
      </div>
    </section>
  );
}
