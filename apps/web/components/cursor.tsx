"use client";
import { useEffect, useRef } from "react";

/**
 * Custom cursor for the staff area: a small gold dot that tracks the pointer exactly and a thin ring that trails it.
 * The ring stays small on purpose (never more than 34px) and changes shape by what is under the pointer:
 *   button or link      ring grows a little and fills with a gold wash, the dot shrinks
 *   text field          ring becomes a thin vertical bar, like a text caret
 *   disabled control    ring turns dashed and dims
 *   pressed             ring tightens
 *   table row, tile     ring grows slightly without a fill
 * Touch devices and people who prefer reduced motion keep the normal cursor.
 */
const SEL = {
  text: 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]',
  action: 'button, a[href], [role="button"], [role="tab"], [role="link"], [role="radio"], summary, select, label[for], input[type=checkbox], input[type=radio], .ring, .rowlink, .lab',
  off: ':disabled, [aria-disabled="true"]',
};

export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || calm) return;
    const d = dot.current!, r = ring.current!;
    document.documentElement.classList.add("has-cursor");
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, shown = false;
    const state = (s: string) => { r.dataset.s = s; d.dataset.s = s; };

    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      if (!shown) { shown = true; rx = x; ry = y; d.style.opacity = "1"; r.style.opacity = "1"; }
      d.style.transform = `translate3d(${x}px,${y}px,0)`;
    };
    const over = (e: PointerEvent) => {
      const t = e.target as Element | null; if (!t || !t.closest) return;
      if (t.closest(SEL.off)) return state("off");
      if (t.closest(SEL.text)) return state("text");
      if (t.closest(SEL.action)) return state("action");
      if (t.closest("tr, .tile, .ms, .tl-item, .card")) return state("soft");
      state("idle");
    };
    const down = () => r.classList.add("press"), up = () => r.classList.remove("press");
    const leave = () => { shown = false; d.style.opacity = "0"; r.style.opacity = "0"; };
    const tick = () => { rx += (x - rx) * 0.2; ry += (y - ry) * 0.2; r.style.transform = `translate3d(${rx}px,${ry}px,0)`; raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerover", over, { passive: true });
    window.addEventListener("pointerdown", down); window.addEventListener("pointerup", up);
    document.documentElement.addEventListener("mouseleave", leave);
    return () => {
      cancelAnimationFrame(raf); document.documentElement.classList.remove("has-cursor");
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerover", over);
      window.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("mouseleave", leave);
    };
  }, []);

  return (<><div ref={ring} className="cur-ring" data-s="idle" aria-hidden="true"><i /></div><div ref={dot} className="cur-dot" data-s="idle" aria-hidden="true" /></>);
}
