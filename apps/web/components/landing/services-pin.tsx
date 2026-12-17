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
    const cards = Array.from(t.children) as HTMLElement[], n = cards.length, g = () => parseFloat(getComputedStyle(t).columnGap) || 20;
    let dist = 0, top = 0, raf = 0, last = -1, bw = 280, aw = 520, vw = 1200;
    const hold = () => innerHeight * 0.55;           // the last card stays centred for a moment before the page moves on
    const measure = () => {
      if (mq.matches) { s.style.height = ""; t.style.transform = ""; cards.forEach((c) => { c.style.width = ""; c.classList.add("on"); }); return; }
      vw = document.documentElement.clientWidth;
      bw = vw < 760 ? vw * 0.66 : Math.min(Math.max(250, vw * 0.22), 330); aw = Math.min(bw * 2.05, vw * (vw < 760 ? 0.84 : 0.56));
      // One pixel of scroll moves the row one pixel sideways, so vertical and horizontal scrolling run at the same rate.
      dist = (n - 1) * ((aw + bw) / 2 + g());
      s.style.height = innerHeight + dist + hold() + "px";
      top = s.getBoundingClientRect().top + scrollY;
      paint();
    };
    const sm = (x: number) => x * x * (3 - 2 * x);
    // Layout is driven by one number, f: which card sits in the middle (fractional while scrolling). Cards near f widen, the rest stay narrow.
    const paint = () => {
      raf = 0; if (mq.matches) return;
      const p = dist ? Math.max(0, Math.min(1, (scrollY - top) / dist)) : 0, f = p * (n - 1), gap = g();
      const w: number[] = [];
      for (let i = 0; i < n; i++) { const b = sm(Math.max(0, 1 - Math.abs(f - i))); w.push(bw + (aw - bw) * b); cards[i].style.width = w[i].toFixed(1) + "px"; cards[i].style.setProperty("--b", b.toFixed(3)); cards[i].classList.toggle("on", b > 0.55); }
      let x = 0; const c: number[] = [];
      for (let i = 0; i < n; i++) { c.push(x + w[i] / 2); x += w[i] + gap; }
      const lo = Math.floor(f), hi = Math.min(n - 1, lo + 1), cc = c[lo] + (c[hi] - c[lo]) * (f - lo);
      t.style.transform = `translate3d(${(vw / 2 - cc).toFixed(1)}px,0,0)`;
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(3)})`;
      const i = Math.round(f); if (i !== last) { last = i; setIdx(i); }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(paint); };
    // Sideways input (trackpad swipe, shift+wheel, arrow keys, touch swipe) also moves the section along.
    const inView = () => { const r = s.getBoundingClientRect(); return r.top <= 1 && r.bottom >= innerHeight - 1; };
    const wheel = (e: WheelEvent) => { if (mq.matches || !inView()) return; const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; if (Math.abs(dx) > Math.abs(e.shiftKey ? 0 : e.deltaY) && Math.abs(dx) > 0) { e.preventDefault(); scrollBy({ top: dx, behavior: "instant" as ScrollBehavior }); } };
    const key = (e: KeyboardEvent) => { if (mq.matches || !inView() || (e.target as HTMLElement)?.closest?.("input, textarea")) return; if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); scrollBy({ top: (e.key === "ArrowRight" ? 1 : -1) * Math.max(340, innerHeight * 0.62), behavior: "smooth" }); } };
    let tx = 0, ty = 0, dir = "";
    const ts = (e: TouchEvent) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; dir = ""; };
    const tm = (e: TouchEvent) => { if (mq.matches || !inView()) return; const dx = e.touches[0].clientX - tx, dy = e.touches[0].clientY - ty; if (!dir && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) dir = Math.abs(dx) > Math.abs(dy) ? "x" : "y"; if (dir === "x") { e.preventDefault(); scrollBy({ top: -dx * 1.4, behavior: "instant" as ScrollBehavior }); tx = e.touches[0].clientX; } };
    document.fonts?.ready.then(measure); measure();
    addEventListener("scroll", on, { passive: true }); let lw = innerWidth, lh = innerHeight;
    const onResize = () => { if (innerWidth !== lw || Math.abs(innerHeight - lh) > 160) { lw = innerWidth; lh = innerHeight; measure(); } };
    addEventListener("resize", onResize); mq.addEventListener("change", measure);
    s.addEventListener("wheel", wheel, { passive: false }); addEventListener("keydown", key);
    s.addEventListener("touchstart", ts, { passive: true }); s.addEventListener("touchmove", tm, { passive: false });
    return () => { removeEventListener("scroll", on); removeEventListener("resize", onResize); mq.removeEventListener("change", measure); s.removeEventListener("wheel", wheel); removeEventListener("keydown", key); s.removeEventListener("touchstart", ts); s.removeEventListener("touchmove", tm); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section id="services" className="pin" ref={sec} aria-labelledby="h-services">
      <div className="pin-stick">
        <div className="pin-head">
          <h2 id="h-services">Services that we offer</h2>
          <span className="pin-count" aria-live="polite"><b>{idx + 1}</b> of {SERVICES.length}</span>
        </div>
        <ul className="pin-track" ref={track} aria-label="Our services">
          {SERVICES.map((s) => (
            <li key={s.n} className="svc" tabIndex={0} style={{ ["--n" as string]: SERVICES.indexOf(s) }}>
              <div className="svc-ph" aria-hidden="true">
                {pics[`/services/${slug(s.name)}.jpg`] && <img src={`/services/${slug(s.name)}.jpg`} alt={`${s.name} at Zivon Fitness`} decoding="async" loading="lazy" />}
              </div>
              <span className="svc-n">{s.n}</span>
                <div className="svc-body"><h3>{s.name}</h3><p>{s.text}</p></div>
            </li>
          ))}
        </ul>
        <div className="pin-bar" aria-hidden="true"><i ref={bar as React.RefObject<HTMLElement>} /></div>
      </div>
    </section>
  );
}
