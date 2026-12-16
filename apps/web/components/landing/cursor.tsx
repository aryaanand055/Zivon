"use client";
import { useEffect, useRef } from "react";

/**
 * Desktop-only cursor touches, kept quiet: a soft warm light that trails the pointer, a thin ring that swells over anything clickable,
 * and a gentle 3D tilt on cards. Off for touch screens and for reduced motion.
 */
export function Cursor() {
  const glow = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const g = glow.current!, r = ring.current!;
    let tx = innerWidth / 2, ty = innerHeight / 2, gx = tx, gy = ty, rx = tx, ry = ty, on = false, raf = 0, big = false;
    const move = (e: PointerEvent) => {
      tx = e.clientX; ty = e.clientY;
      if (!on) { on = true; g.style.opacity = "1"; r.style.opacity = "1"; }
      const hot = !!(e.target as HTMLElement)?.closest?.("a, button, summary, [role=button], input, label");
      if (hot !== big) { big = hot; r.classList.toggle("hot", hot); }
    };
    const leave = () => { on = false; g.style.opacity = "0"; r.style.opacity = "0"; };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      gx += (tx - gx) * 0.08; gy += (ty - gy) * 0.08; rx += (tx - rx) * 0.22; ry += (ty - ry) * 0.22;
      g.style.transform = `translate3d(${gx - 260}px, ${gy - 260}px, 0)`;
      r.style.transform = `translate3d(${rx - 18}px, ${ry - 18}px, 0)`;
    };
    // Tilt: cards lean toward the pointer, then settle.
    const tilts = Array.from(document.querySelectorAll<HTMLElement>(".svc, .facts, .quotes figure, .faq details"));
    const offs = tilts.map((el) => {
      const mv = (e: PointerEvent) => {
        const b = el.getBoundingClientRect(), px = (e.clientX - b.left) / b.width - 0.5, py = (e.clientY - b.top) / b.height - 0.5;
        el.style.transform = `perspective(900px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 8).toFixed(2)}deg) translateZ(0)`;
      };
      const lv = () => { el.style.transform = ""; };
      el.addEventListener("pointermove", mv); el.addEventListener("pointerleave", lv);
      return () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerleave", lv); el.style.transform = ""; };
    });
    addEventListener("pointermove", move, { passive: true }); document.addEventListener("pointerleave", leave);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); offs.forEach((f) => f()); };
  }, []);
  return (<><div ref={glow} className="cur-glow" aria-hidden="true" /><div ref={ring} className="cur-ring" aria-hidden="true" /></>);
}
