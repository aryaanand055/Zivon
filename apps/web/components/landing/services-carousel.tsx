"use client";
import { useEffect, useRef, useState } from "react";
import { SERVICES } from "./content";

/**
 * Services as a sideways carousel with depth: the card in the middle faces you, the ones either side
 * turn away and sit further back. Native scrolling (swipe, trackpad, keys), plus drag with a mouse and arrow buttons.
 */
export function ServicesCarousel() {
  const rail = useRef<HTMLUListElement>(null);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const el = rail.current; if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cards = Array.from(el.children) as HTMLElement[];
    let raf = 0;
    const paint = () => {
      raf = 0;
      const mid = el.scrollLeft + el.clientWidth / 2; let best = 0, bd = 1e9;
      cards.forEach((c, i) => {
        const cc = c.offsetLeft + c.offsetWidth / 2, d = (cc - mid) / c.offsetWidth; // 0 in the middle, +-1 one card away
        const a = Math.abs(d); if (a < bd) { bd = a; best = i; }
        if (reduce) return;
        const k = Math.max(-2.2, Math.min(2.2, d));
        c.style.transform = `translate3d(0, 0, ${-Math.abs(k) * 120}px) rotateY(${-k * 24}deg) scale(${1 - Math.abs(k) * 0.06})`;
        c.style.opacity = String(Math.max(0.28, 1 - Math.abs(k) * 0.34));
      });
      setIdx(best);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(paint); };
    el.addEventListener("scroll", on, { passive: true }); addEventListener("resize", on); paint();

    // mouse drag (touch and trackpad already scroll natively)
    let down = false, sx = 0, sl = 0, moved = false;
    const pd = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; down = true; moved = false; sx = e.clientX; sl = el.scrollLeft; };
    const pm = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) { moved = true; el.classList.add("dragging"); } if (moved) el.scrollLeft = sl - dx; };
    const pu = () => { if (!down) return; down = false; el.classList.remove("dragging"); };
    el.addEventListener("pointerdown", pd); addEventListener("pointermove", pm); addEventListener("pointerup", pu);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", on); removeEventListener("resize", on); el.removeEventListener("pointerdown", pd); removeEventListener("pointermove", pm); removeEventListener("pointerup", pu); };
  }, []);

  const go = (dir: number) => {
    const el = rail.current; if (!el) return;
    const c = el.children[Math.max(0, Math.min(SERVICES.length - 1, idx + dir))] as HTMLElement;
    el.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - el.clientWidth / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const key = (e: React.KeyboardEvent) => { if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } };

  return (
    <div className="carousel">
      <ul ref={rail} className="rail" data-drag tabIndex={0} role="group" aria-roledescription="carousel" aria-label="Our services, scroll sideways" onKeyDown={key}>
        {SERVICES.map((s, i) => (
          <li key={s.n} className={"svc" + (i === idx ? " on" : "")} aria-label={`${i + 1} of ${SERVICES.length}`}>
            <span className="svc-n">{s.n}</span>
            <h3>{s.name}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ul>
      <div className="car-ctl">
        <span className="car-count" aria-live="polite"><b>{String(idx + 1).padStart(2, "0")}</b> / {SERVICES.length}</span>
        <div className="car-bar" aria-hidden="true"><i style={{ width: `${((idx + 1) / SERVICES.length) * 100}%` }} /></div>
        <button type="button" className="car-btn" onClick={() => go(-1)} disabled={idx === 0} aria-label="Previous service">←</button>
        <button type="button" className="car-btn" onClick={() => go(1)} disabled={idx === SERVICES.length - 1} aria-label="Next service">→</button>
      </div>
    </div>
  );
}
