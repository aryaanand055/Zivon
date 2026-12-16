/**
 * The title's fill: thirteen thin horizontal bands sweep across the word from left to right, each with its own delay, duration and easing,
 * so the front is ragged and alive and never moves letter by letter. Positions are written as CSS lengths (--a0..--a12) on the reel.
 */
const N = 13;
const EASES = [
  (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  (t: number) => 1 - Math.pow(1 - t, 4),
  (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -9 * t)),
];

export function measureTitle(reel: HTMLElement) {
  const chs = Array.from(reel.querySelectorAll<HTMLElement>(".ch"));
  const base = reel.getBoundingClientRect().left;
  // offsetLeft ignores the letters' entrance transforms, so this is the settled layout.
  const first = chs[0]?.offsetLeft ?? 0;
  const last = chs[chs.length - 1];
  const W = last ? last.offsetLeft - first + last.offsetWidth : reel.scrollWidth;
  chs.forEach((c) => c.style.setProperty("--ox", c.offsetLeft - first + "px"));
  reel.style.setProperty("--W", W + "px");
  void base;
  return W;
}

export function startFill(reel: HTMLElement, delay: number, instant: boolean) {
  let W = measureTitle(reel);
  const prog = new Array(N).fill(0);
  const apply = () => prog.forEach((p, i) => reel.style.setProperty(`--a${i}`, -60 + (W + 120) * p + "px"));
  const onResize = () => { W = measureTitle(reel); apply(); };
  addEventListener("resize", onResize);
  if (instant) { prog.fill(1); apply(); reel.classList.add("filled"); return () => removeEventListener("resize", onResize); }
  const bands = prog.map(() => ({ d: Math.random() * 1300, dur: 1500 + Math.random() * 1200, e: EASES[Math.floor(Math.random() * EASES.length)] }));
  let raf = 0, t0 = 0, dead = false;
  const tick = (now: number) => {
    if (dead) return;
    if (!t0) t0 = now;
    const t = now - t0; let done = true;
    bands.forEach((b, i) => { const x = Math.min(1, Math.max(0, (t - b.d) / b.dur)); prog[i] = b.e(x); if (x < 1) done = false; });
    apply();
    if (done) reel.classList.add("filled"); else raf = requestAnimationFrame(tick);
  };
  const tm = window.setTimeout(() => { raf = requestAnimationFrame(tick); }, delay);
  return () => { dead = true; clearTimeout(tm); cancelAnimationFrame(raf); removeEventListener("resize", onResize); };
}
