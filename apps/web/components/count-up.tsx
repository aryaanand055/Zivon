"use client";
import { useEffect, useRef, useState } from "react";

/** A number that counts up once when it first appears. Plain number for reduced-motion. */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const [n, setN] = useState(0);
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current || !Number.isFinite(value)) { setN(value); return; }
    seen.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0) { setN(value); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / ms); setN(Math.round(value * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <i className="num" style={{ fontStyle: "normal" }}>{n}</i>;
}
