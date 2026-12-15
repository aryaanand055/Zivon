"use client";
import { useEffect, useRef } from "react";

/**
 * Real satin ribbons, drawn on one fixed canvas behind the page. Each ribbon is a strip with a twist along its
 * length: where it faces you it is wide and bright, where it turns edge-on it narrows and darkens, so it reads as a
 * folded ribbon, not a line. A slow wave and a drifting twist keep it alive, and scroll reshapes it from section to
 * section (every element marked data-rk is a keyframe). In the last stretch the twist relaxes, the ribbons settle
 * onto the swooshes of the Zivon Fitness logo, and the real logo fades in over them.
 */

export type Pt = [number, number];
export const ease = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A line a -> b with a sine wobble, as 10 Bezier control points. Screen units 0..1. */
export function flow(a: Pt, b: Pt, amp: number, freq: number, phase: number): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  return Array.from({ length: 10 }, (_, i) => { const t = i / 9, o = amp * Math.sin(t * Math.PI * freq + phase); return [a[0] + dx * t + nx * o, a[1] + dy * t + ny * o] as Pt; });
}
/** 4 anchors -> 10 Bezier points through them (Catmull-Rom). */
export function through(p: Pt[]): Pt[] {
  const g = (i: number) => p[Math.max(0, Math.min(3, i))];
  const out: Pt[] = [p[0]];
  for (let i = 0; i < 3; i++) {
    const a = g(i), b = g(i + 1), pr = g(i - 1), nx = g(i + 2);
    out.push([a[0] + (b[0] - pr[0]) / 6, a[1] + (b[1] - pr[1]) / 6], [b[0] - (nx[0] - a[0]) / 6, b[1] - (nx[1] - a[1]) / 6], b);
  }
  return out;
}

// Flow shapes, one per keyframe except the last. Ribbon 0: gold (top swoosh), 1: white (Z), 2: gold (lower swoosh).
export const FLOW: Pt[][][] = [
  [flow([-0.2, 0.7], [1.2, 0.16], 0.17, 2.2, 0.3), flow([-0.2, 0.18], [1.2, 0.8], 0.13, 1.6, 1.4), flow([-0.2, 0.9], [1.2, 0.1], 0.11, 2.6, 0.2), flow([1.2, 0.3], [-0.2, 0.92], 0.15, 1.8, 2.1), flow([-0.2, 0.12], [1.2, 0.5], 0.18, 1.2, 0.8)],
  [flow([-0.2, 0.92], [1.2, 0.7], 0.09, 3.0, 1.0), flow([1.2, 0.95], [-0.2, 0.52], 0.1, 2.0, 0.5), flow([-0.2, 0.46], [1.2, 0.97], 0.07, 3.4, 2.0), flow([-0.2, 0.22], [1.2, 0.62], 0.1, 2.4, 0.0), flow([1.2, 0.88], [-0.2, 0.66], 0.12, 1.8, 1.7)],
  [flow([0.85, -0.2], [1.2, 1.15], 0.13, 1.4, 0.0), flow([-0.2, -0.1], [0.55, 1.2], 0.15, 1.6, 1.2), flow([1.2, 0.5], [-0.2, 0.28], 0.1, 2.2, 0.6), flow([0.15, 1.2], [1.2, -0.15], 0.13, 1.4, 2.4), flow([-0.2, 0.96], [1.2, 0.9], 0.1, 2.8, 0.4)],
];

// The logo's three ribbons, traced on the 1038 x 930 logo image (pixels), so the ribbons land on the real swooshes.
export const LW = 1038, LH = 930;
export const LOGO: Pt[][] = [
  through([[68, 152], [300, 172], [560, 150], [790, 126]]),
  through([[700, 124], [792, 160], [560, 360], [298, 528]]),
  through([[300, 546], [560, 506], [800, 462], [1012, 456]]),
];
// width along the ribbon (t 0..1): flowing, and as drawn in the logo (image pixels)
export const WIDTH = [
  { flow: 96, logo: (t: number) => 56 * (1 - t) + 16 },
  { flow: 22, logo: () => 11 },
  { flow: 84, logo: (t: number) => 14 + 112 * Math.pow(t, 1.5) },
];
export const TURNS = [1.5, 1.1, 1.3], PHASE = [0.3, 1.9, 4.0], SPEED = [0.55, 0.4, 0.5];

const mix3 = (a: number[], b: number[], t: number) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c: number[]) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const GOLD = { dark: [92, 56, 14], mid: [201, 150, 59], light: [247, 220, 143], hot: [255, 245, 214] };
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function bezierSamples(p: Pt[], n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 3, s = Math.min(2, Math.floor(u)), t = u - s, a = p[s * 3], b = p[s * 3 + 1], c = p[s * 3 + 2], d = p[s * 3 + 3], m = 1 - t;
    out.push([m * m * m * a[0] + 3 * m * m * t * b[0] + 3 * m * t * t * c[0] + t * t * t * d[0], m * m * m * a[1] + 3 * m * m * t * b[1] + 3 * m * t * t * c[1] + t * t * t * d[1]]);
  }
  return out;
}

export function Ribbons() {
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = cv.current; if (!el) return;
    const ctx = el.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const logo = new Image(); logo.src = "/zivon-logo.png";
    let anchors: number[] = [], w = 0, h = 0, dpr = 1, raf = 0, vis = true, last = 0, scrollV = 0, lastY = scrollY, twistAcc = 0;
    const measure = () => {
      dpr = Math.min(1.5, devicePixelRatio || 1); w = innerWidth; h = innerHeight;
      el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); el.style.width = w + "px"; el.style.height = h + "px";
      anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-rk]")).map((a) => {
        const r = a.getBoundingClientRect(), top = r.top + scrollY;
        return a.dataset.rk === "end" ? top + r.height - h : top - h * 0.35;
      }).map((v, i, arr) => Math.max(v, i ? arr[i - 1] + 1 : 0));
      anchors[0] = 0;
    };

    const draw = (time: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const y = scrollY, nA = anchors.length - 1;
      if (nA < 1) return;
      let k = 0; while (k < nA - 1 && y >= anchors[k + 1]) k++;
      const t = ease(clamp01((y - anchors[k]) / Math.max(1, anchors[k + 1] - anchors[k])));
      const logoT = k === nA - 1 ? t : 0;
      const L = ease(clamp01(logoT / 0.8));            // ribbons settle onto the logo
      const F = ease(clamp01((logoT - 0.62) / 0.38));  // the real logo fades in
      const kw = Math.min(w * 0.86, h * 0.86 * LW / LH, 880) / LW, lx = w / 2 - (LW / 2) * kw, ly = h / 2 - (LH / 2) * kw;
      const wobble = reduce ? 0 : 1;

      for (const r of [2, 1, 0]) {
        const A = FLOW[r][Math.min(k, FLOW[r].length - 1)], B = k + 1 < nA ? FLOW[r][Math.min(k + 1, FLOW[r].length - 1)] : null;
        const pts = A.map((a, i) => {
          const fl: Pt = B ? [lerp(a[0], B[i][0], t) * w, lerp(a[1], B[i][1], t) * h] : [a[0] * w, a[1] * h];
          const tg: Pt = [lx + LOGO[r][i][0] * kw, ly + LOGO[r][i][1] * kw];
          const sway = wobble * (1 - L) * Math.sin(time * 0.0009 + i * 0.9 + r * 2) * (h * 0.018);
          return [lerp(fl[0], tg[0], L), lerp(fl[1], tg[1], L) + sway] as Pt;
        });
        const N = 140, S = bezierSamples(pts, N);
        const wf = WIDTH[r].flow * Math.min(1, w / 900 + 0.35);
        const left: Pt[] = [], right: Pt[] = [], lum: number[] = [], spec: number[] = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N, p = S[i], q = S[Math.min(N, i + 1)], o = S[Math.max(0, i - 1)];
          let tx = q[0] - o[0], ty = q[1] - o[1]; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
          const phi = PHASE[r] + u * TURNS[r] * Math.PI * 2 + twistAcc * SPEED[r] * wobble;
          const c = Math.cos(phi) * (1 - L) + L * 0.92;   // twist relaxes as the ribbon becomes the logo
          const prof = 0.2 + 0.8 * Math.pow(Math.sin(Math.PI * clamp01(u * 0.96 + 0.02)), 0.55);
          const wid = lerp(wf * prof, WIDTH[r].logo(u) * kw, L) * (0.16 + 0.84 * Math.abs(c));
          left.push([p[0] - ty * wid / 2, p[1] + tx * wid / 2]); right.push([p[0] + ty * wid / 2, p[1] - tx * wid / 2]);
          lum.push(c); spec.push(0.5 + 0.38 * Math.sin(phi + 1.2));
        }
        const white = r === 1;
        for (let i = 0; i < N; i++) {
          const c = (lum[i] + lum[i + 1]) / 2, sp = (spec[i] + spec[i + 1]) / 2;
          const face = Math.max(0, c), back = Math.max(0, -c);
          const g = ctx.createLinearGradient(left[i][0], left[i][1], right[i][0], right[i][1]);
          if (white) {
            const v = 205 + 50 * face - 60 * back;
            g.addColorStop(0, rgb([v - 40, v - 40, v - 40])); g.addColorStop(0.5, rgb([v, v - 4, v - 14])); g.addColorStop(1, rgb([v - 60, v - 60, v - 64]));
          } else {
            const lit = 0.25 + 0.75 * face - 0.35 * back;
            const base = mix3(GOLD.dark, GOLD.mid, clamp01(lit * 1.1));
            const mid = mix3(GOLD.mid, GOLD.light, clamp01(lit));
            const hi = mix3(GOLD.light, GOLD.hot, face * 0.8);
            g.addColorStop(0, rgb(base)); g.addColorStop(Math.max(0.05, sp - 0.22), rgb(mid)); g.addColorStop(sp, rgb(hi)); g.addColorStop(Math.min(0.95, sp + 0.25), rgb(mid)); g.addColorStop(1, rgb(mix3(GOLD.dark, base, 0.6)));
          }
          ctx.fillStyle = g; ctx.strokeStyle = g; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(left[i][0], left[i][1]); ctx.lineTo(left[i + 1][0], left[i + 1][1]); ctx.lineTo(right[i + 1][0], right[i + 1][1]); ctx.lineTo(right[i][0], right[i][1]); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
      // the real logo arrives over the settled ribbons
      if (F > 0 && logo.complete && logo.naturalWidth) {
        ctx.globalAlpha = F; ctx.drawImage(logo, lx, ly, LW * kw, LH * kw); ctx.globalAlpha = 1;
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!vis || document.hidden || now - last < 22) return;
      const dt = Math.min(60, now - last || 16); last = now;
      const dy = scrollY - lastY; lastY = scrollY; scrollV = scrollV * 0.9 + dy * 0.1;
      twistAcc += dt * 0.001 + scrollV * 0.012;
      draw(now);
    };
    measure();
    document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure); ro.observe(document.body);
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; }); io.observe(el);
    addEventListener("resize", measure);
    const still = () => draw(0);
    if (reduce) { addEventListener("scroll", still, { passive: true }); logo.onload = still; still(); }
    else raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener("resize", measure); removeEventListener("scroll", still); };
  }, []);

  return <canvas ref={cv} className="ribbons" aria-hidden="true" />;
}
