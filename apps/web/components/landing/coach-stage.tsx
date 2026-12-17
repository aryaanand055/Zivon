"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The coaches take turns as you scroll: the first rises in, the second joins, the first steps out to the side and the third comes in.
 * Driven by scroll position (and reversed when scrolling back), so all three have been on stage by the time the section is passed.
 * The same progress slides the giant word behind them, which also works on phones (no scroll-timeline CSS needed).
 */
const PEOPLE = [
  { src: "/coach-1.webp", w: 312, h: 1074, scale: 1, slot: 0 },
  { src: "/coach-2.webp", w: 386, h: 1100, scale: 1, slot: 1 },
  { src: "/coach-3.webp", w: 812, h: 1100, scale: 0.8, slot: 0 },
];
type S = "off" | "in" | "out";
// step 0: nobody, 1: first, 2: first and second, 3: second, 4: second and third
const stateAt = (i: number, step: number): S =>
  i === 0 ? (step < 1 ? "off" : step <= 2 ? "in" : "out") : i === 1 ? (step < 2 ? "off" : "in") : step < 4 ? "off" : "in";

export function CoachStage() {
  const host = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = host.current; if (!el) return;
    const fig = el.closest<HTMLElement>(".coach-fig");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(2); return; }
    let raf = 0, last = -1;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), vh = innerHeight;
      if (r.bottom < -vh || r.top > vh * 2) return;
      // 0 when the stage's top reaches the bottom of the screen, 1 when it has risen to 35% from the top
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.95)));
      const s = p < 0.12 ? 0 : p < 0.34 ? 1 : p < 0.56 ? 2 : p < 0.76 ? 3 : 4;
      if (s !== last) { last = s; setStep(s); }
      fig?.style.setProperty("--wp", Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))).toFixed(3));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div ref={host} className="coach-img coach-stage" role="img" aria-label="Zivon coaches">
      {PEOPLE.map((p, i) => (
        <img key={p.src} className={"cf " + stateAt(i, step)} data-slot={p.slot} src={p.src} alt="" width={p.w} height={p.h} loading="lazy" style={{ ["--s" as string]: p.scale }} />
      ))}
    </div>
  );
}
