"use client";
import { useEffect, useRef } from "react";

/**
 * Desktop cursor polish: a soft gold light that trails the pointer, a thin ring that grows over links,
 * and primary buttons that lean toward the pointer. Off for touch, and off for reduced motion.
 */
export function Cursor() {
  const glow = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement; root.classList.add("has-cursor");
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, gx = x, gy = y, raf = 0, hover = false, drag = false, seen = false;
    const set = (el: HTMLElement | null, px: number, py: number, s = 1) => { if (el) el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -50%) scale(${s})`; };
    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      if (!seen) { seen = true; rx = gx = x; ry = gy = y; root.classList.add("cursor-on"); }
      const t = e.target as HTMLElement | null;
      hover = !!t?.closest("a, button, summary, [data-cursor]");
      drag = !!t?.closest("[data-drag]");
      root.classList.toggle("cursor-hover", hover && !drag); root.classList.toggle("cursor-drag", drag);
      // primary buttons lean toward the pointer
      const m = t?.closest<HTMLElement>(".btn");
      document.querySelectorAll<HTMLElement>(".btn.magnet").forEach((b) => { if (b !== m) b.style.transform = ""; });
      if (m?.classList.contains("magnet")) { const r = m.getBoundingClientRect(); m.style.transform = `translate(${(x - (r.left + r.width / 2)) * 0.14}px, ${(y - (r.top + r.height / 2)) * 0.2}px)`; }
    };
    const leave = () => root.classList.remove("cursor-on");
    const enter = () => seen && root.classList.add("cursor-on");
    const tick = () => {
      raf = requestAnimationFrame(tick);
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2; gx += (x - gx) * 0.07; gy += (y - gy) * 0.07;
      set(glow.current, gx, gy); set(ring.current, rx, ry); set(dot.current, x, y);
    };
    addEventListener("pointermove", move, { passive: true }); document.addEventListener("pointerleave", leave); document.addEventListener("pointerenter", enter);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); document.removeEventListener("pointerenter", enter); root.classList.remove("has-cursor", "cursor-on", "cursor-hover", "cursor-drag"); };
  }, []);

  return (<div className="cur" aria-hidden="true"><div ref={glow} className="cur-glow" /><div ref={ring} className="cur-ring"><span>Drag</span></div><div ref={dot} className="cur-dot" /></div>);
}
