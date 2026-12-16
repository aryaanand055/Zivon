"use client";
import { useEffect, useRef } from "react";

/**
 * Desktop cursor: one small gold dot. It swells into a ring over links, shows a word over the service cards and FAQ rows,
 * inverts the picture under it over the coach photo and the title, narrows to a bar over text fields, and shrinks over reading text.
 * Off for touch screens and for reduced motion (the system cursor stays).
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const d = dot.current!, n = inner.current!;
    let tx = innerWidth / 2, ty = innerHeight / 2, x = tx, y = ty, on = false, raf = 0, state = "", label = "";
    const html = document.documentElement; html.classList.add("cur-on");
    const set = (st: string, text: string) => {
      if (st !== state) { state = st; if (st) d.dataset.s = st; else delete d.dataset.s; }
      if (text !== label) { label = text; n.textContent = text; }
    };
    const move = (e: PointerEvent) => {
      tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(tick);
      if (!on) { on = true; d.style.opacity = "1"; x = tx; y = ty; }
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest) return;
      if (t.closest("input, textarea, select")) set("field", "");
      else if (t.closest("summary")) set("open", t.closest("details")?.hasAttribute("open") ? "Close" : "Open");
      else if (t.closest("a, button, [role=button], label")) set("link", "");
      else if (t.closest(".svc")) set("drag", "Scroll");
      else if (t.closest(".coach-img")) set("photo", "");
      else if (t.closest(".reel")) set("title", "");
      else if (t.closest("p, h2, h3, li, figcaption, blockquote")) set("text", "");
      else set("", "");
    };
    const leave = () => { on = false; d.style.opacity = "0"; };
    const down = () => d.classList.add("down"), up = () => d.classList.remove("down");
    // The loop only runs while the dot is catching up with the pointer, then sleeps until the next move.
    const tick = () => {
      x += (tx - x) * 0.3; y += (ty - y) * 0.3;
      d.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0;
    };
    addEventListener("pointermove", move, { passive: true }); document.addEventListener("pointerleave", leave); addEventListener("pointerdown", down); addEventListener("pointerup", up);
    return () => { cancelAnimationFrame(raf); html.classList.remove("cur-on"); removeEventListener("pointermove", move); removeEventListener("pointerdown", down); removeEventListener("pointerup", up); document.removeEventListener("pointerleave", leave); };
  }, []);
  return <div ref={dot} className="cur-dot" aria-hidden="true"><div ref={inner} className="cur-in" /></div>;
}
