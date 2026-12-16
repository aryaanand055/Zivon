/**
 * Light on the title follows the pointer. Each letter keeps its own highlight, placed where the pointer sits relative to that
 * letter and eased at its own pace, so the letters catch the light one by one instead of as a single sheet.
 */
export function startGlare(reel: HTMLElement) {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const chs = Array.from(reel.querySelectorAll<HTMLElement>(".ch"));
  const st = chs.map((_, i) => ({ x: 50, y: -40, g: 0, rate: 0.09 + ((i * 37) % 5) * 0.022 }));
  let px = -9999, py = -9999, raf = 0, active = false;
  const move = (e: PointerEvent) => { px = e.clientX; py = e.clientY; if (!active) { active = true; raf = requestAnimationFrame(tick); } };
  const tick = () => {
    if (scrollY > innerHeight * 1.2) { active = false; return; }
    let moving = false;
    chs.forEach((c, i) => {
      const r = c.getBoundingClientRect(), s = st[i];
      const tx = ((px - r.left) / r.width) * 100, ty = ((py - r.top) / r.height) * 100;
      const d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2)) / Math.max(r.width, r.height);
      const tg = Math.max(0, Math.min(1, 1.35 - d * 0.9));
      s.x += (tx - s.x) * s.rate; s.y += (ty - s.y) * s.rate; s.g += (tg - s.g) * s.rate;
      if (Math.abs(tx - s.x) > 0.3 || Math.abs(ty - s.y) > 0.3 || Math.abs(tg - s.g) > 0.005) moving = true;
      c.style.setProperty("--gx", s.x.toFixed(1) + "%"); c.style.setProperty("--gy", s.y.toFixed(1) + "%"); c.style.setProperty("--gi", s.g.toFixed(3));
    });
    if (moving) raf = requestAnimationFrame(tick); else active = false;
  };
  addEventListener("pointermove", move, { passive: true });
  return () => { removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
}
