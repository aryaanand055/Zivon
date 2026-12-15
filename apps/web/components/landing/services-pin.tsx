"use client";
import { useEffect, useRef, useState } from "react";
import { SERVICES } from "./content";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Services: the section pins to the screen and scrolling moves the cards sideways through all ten,
 * and only then does the page carry on down. Each card is a photo with its title on it; the description
 * appears on hover or focus. Photos are looked up at /services/<slug>.jpg and simply hidden if missing.
 */
export function ServicesPin() {
  const sec = useRef<HTMLElement>(null), track = useRef<HTMLUListElement>(null), bar = useRef<HTMLElement>(null);
  const [idx, setIdx] = useState(0);
  const [pics, setPics] = useState<Record<string, boolean>>({});
  // only show a photo once it has actually loaded, so missing photos never show a broken image
  useEffect(() => {
    SERVICES.forEach((s) => { const src = `/services/${slug(s.name)}.jpg`; const im = new Image(); im.onload = () => setPics((p) => ({ ...p, [src]: true })); im.src = src; });
  }, []);

  useEffect(() => {
    const s = sec.current, t = track.current; if (!s || !t) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    let dist = 0, top = 0, raf = 0, last = -1;
    const measure = () => {
      if (mq.matches) { s.style.height = ""; t.style.transform = ""; return; }
      const vw = document.documentElement.clientWidth, pad = parseFloat(getComputedStyle(t).paddingLeft) || 0;
      dist = Math.max(0, t.scrollWidth - vw + pad * 0.4);
      s.style.height = innerHeight + dist + "px";
      top = s.getBoundingClientRect().top + scrollY;
      paint();
    };
    const paint = () => {
      raf = 0; if (mq.matches) return;
      const p = dist ? Math.max(0, Math.min(1, (scrollY - top) / dist)) : 0;
      t.style.transform = `translate3d(${(-p * dist).toFixed(1)}px,0,0)`;
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(3)})`;
      const i = Math.min(SERVICES.length - 1, Math.round(p * (SERVICES.length - 1)));
      if (i !== last) { last = i; setIdx(i); }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(paint); };
    document.fonts?.ready.then(measure); measure();
    addEventListener("scroll", on, { passive: true }); addEventListener("resize", measure); mq.addEventListener("change", measure);
        return () => { removeEventListener("scroll", on); removeEventListener("resize", measure); mq.removeEventListener("change", measure); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section id="services" className="pin" ref={sec} aria-labelledby="h-services">
      <div className="pin-stick">
        <div className="pin-head">
          <h2 id="h-services">Ten ways to move.</h2>
          <span className="pin-count" aria-live="polite"><b>{String(idx + 1).padStart(2, "0")}</b> / {SERVICES.length}</span>
        </div>
        <ul className="pin-track" ref={track} aria-label="Our services">
          {SERVICES.map((s) => (
            <li key={s.n} className="svc" tabIndex={0}>
              <div className="svc-ph" aria-hidden="true">
                {pics[`/services/${slug(s.name)}.jpg`] && <img src={`/services/${slug(s.name)}.jpg`} alt="" decoding="async" />}
                <span className="svc-n">{s.n}</span>
              </div>
              <div className="svc-body"><h3>{s.name}</h3><p>{s.text}</p></div>
            </li>
          ))}
        </ul>
        <div className="pin-bar" aria-hidden="true"><i ref={bar as React.RefObject<HTMLElement>} /></div>
      </div>
    </section>
  );
}
