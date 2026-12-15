"use client";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * The gliding highlight behind the active menu item. Place it inside a positioned nav;
 * it finds the child marked aria-current="page" and slides to it.
 */
export function Glide() {
  const ref = useRef<HTMLSpanElement>(null);
  const path = usePathname();
  const place = () => {
    const el = ref.current, host = el?.parentElement;
    if (!el || !host) return;
    const cur = host.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!cur || !cur.offsetWidth) { el.classList.remove("on"); return; }
    // Underline under the current item; in the vertical sidebar a thin bar at its left edge.
    const vertical = host.classList.contains("side-nav") && getComputedStyle(host).flexDirection === "column";
    if (vertical) { el.style.width = "2px"; el.style.height = cur.offsetHeight + "px"; el.style.transform = `translate(${cur.offsetLeft}px, ${cur.offsetTop}px)`; }
    else { el.style.width = cur.offsetWidth - 28 + "px"; el.style.height = "2px"; el.style.transform = `translate(${cur.offsetLeft + 14}px, ${cur.offsetTop + cur.offsetHeight - 6}px)`; }
    el.classList.add("on");
  };
  useLayoutEffect(() => { const id = requestAnimationFrame(place); return () => cancelAnimationFrame(id); }, [path]);
  useEffect(() => { window.addEventListener("resize", place); document.fonts?.ready.then(place); return () => window.removeEventListener("resize", place); }, []);
  return <span ref={ref} className="glide" aria-hidden="true" />;
}
