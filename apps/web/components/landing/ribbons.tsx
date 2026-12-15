"use client";
import { useEffect, useRef } from "react";

/**
 * Three ribbons, like the swooshes in the Zivon logo, laid over the whole page in a fixed SVG.
 * Their shape is tied to scroll: each element marked data-rk is a keyframe, and between two keyframes
 * every control point slides smoothly from one shape to the next. At the last keyframe the ribbons settle
 * into the logo itself: the top gold swoosh, the cream Z stroke and the lower gold swoosh, with the maroon
 * disc and the wordmark fading in behind and below them.
 */

type Pt = [number, number];
const N = 10; // 3 cubic segments: P0 C C P1 C C P2 C C P3

/** A flowing shape across the screen (normalised 0..1 screen units): a line from a to b with a sine wobble. */
function flow(a: Pt, b: Pt, amp: number, freq: number, phase: number): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  return Array.from({ length: N }, (_, i) => {
    const t = i / (N - 1), o = amp * Math.sin(t * Math.PI * freq + phase);
    return [a[0] + dx * t + nx * o, a[1] + dy * t + ny * o] as Pt;
  });
}

// Flow keyframes for each ribbon, one per data-rk anchor except the last (the logo). Screen units.
const FLOW: Pt[][][] = [
  // ribbon 0: gold, the logo's top swoosh
  [flow([-0.15, 0.62], [1.15, 0.18], 0.16, 2.2, 0.3), flow([-0.15, 0.2], [1.15, 0.75], 0.12, 1.6, 1.4), flow([-0.15, 0.85], [1.15, 0.12], 0.1, 2.6, 0.2),
   flow([1.15, 0.3], [-0.15, 0.9], 0.14, 1.8, 2.1), flow([-0.15, 0.1], [1.15, 0.5], 0.18, 1.2, 0.8)],
  // ribbon 1: cream, the Z stroke
  [flow([-0.15, 0.9], [1.15, 0.72], 0.08, 3.0, 1.0), flow([1.15, 0.92], [-0.15, 0.55], 0.1, 2.0, 0.5), flow([-0.15, 0.5], [1.15, 0.95], 0.06, 3.4, 2.0),
   flow([-0.15, 0.25], [1.15, 0.6], 0.1, 2.4, 0.0), flow([1.15, 0.85], [-0.15, 0.7], 0.12, 1.8, 1.7)],
  // ribbon 2: deep gold, the logo's lower swoosh
  [flow([0.8, -0.15], [1.15, 1.1], 0.12, 1.4, 0.0), flow([-0.15, -0.05], [0.5, 1.15], 0.14, 1.6, 1.2), flow([1.15, 0.5], [-0.15, 0.3], 0.1, 2.2, 0.6),
   flow([0.2, 1.15], [1.15, -0.1], 0.12, 1.4, 2.4), flow([-0.15, 0.95], [1.15, 0.9], 0.1, 2.8, 0.4)],
];

// The logo (square box units, 0..1, centred on the screen). Traced from the Zivon Fitness mark.
const LOGO: Pt[][] = [
  [[0.0, 0.34], [0.12, 0.2], [0.3, 0.14], [0.46, 0.17], [0.56, 0.19], [0.64, 0.2], [0.72, 0.18], [0.78, 0.165], [0.83, 0.15], [0.87, 0.13]],
  [[0.38, 0.235], [0.5, 0.225], [0.62, 0.21], [0.69, 0.2], [0.58, 0.32], [0.42, 0.48], [0.3, 0.62], [0.42, 0.61], [0.56, 0.6], [0.66, 0.6]],
  [[0.16, 0.72], [0.34, 0.6], [0.56, 0.56], [0.72, 0.52], [0.82, 0.49], [0.92, 0.45], [1.0, 0.42], [1.04, 0.4], [1.08, 0.39], [1.12, 0.37]],
];
const W_FLOW = [30, 12, 26], W_LOGO = [0.05, 0.022, 0.048]; // stroke widths: px while flowing, box units in the logo

const ease = (t: number) => t * t * (3 - 2 * t);
const d = (p: Pt[]) => `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}` + [1, 4, 7].map((i) => `C${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)} ${p[i + 1][0].toFixed(1)} ${p[i + 1][1].toFixed(1)} ${p[i + 2][0].toFixed(1)} ${p[i + 2][1].toFixed(1)}`).join("");

export function Ribbons() {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = svg.current; if (!el) return;
    const paths = Array.from(el.querySelectorAll<SVGPathElement>("path[data-r]"));
    const disc = el.querySelector<SVGCircleElement>("circle")!, word = el.querySelector<SVGGElement>("g.word")!;
    let anchors: number[] = [], w = 0, h = 0, raf = 0;
    const measure = () => {
      w = innerWidth; h = innerHeight; el.setAttribute("viewBox", `0 0 ${w} ${h}`);
      anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-rk]")).map((a) => {
        const r = a.getBoundingClientRect(), top = r.top + scrollY;
        return a.dataset.rk === "end" ? top + r.height - h : top - h * 0.35;
      }).map((v, i, arr) => Math.max(v, i ? arr[i - 1] + 1 : 0));
      anchors[0] = 0;
      paint();
    };
    const paint = () => {
      raf = 0;
      const y = scrollY, last = anchors.length - 1;
      let k = 0; while (k < last - 1 && y >= anchors[k + 1]) k++;
      const t = ease(Math.max(0, Math.min(1, (y - anchors[k]) / Math.max(1, anchors[k + 1] - anchors[k]))));
      const S = Math.min(w, h) * (w < 700 ? 0.86 : 0.72), cx = w / 2, cy = h / 2;
      const toScreen = (p: Pt): Pt => [p[0] * w, p[1] * h];
      const toLogo = (p: Pt): Pt => [cx + (p[0] - 0.5) * S, cy + (p[1] - 0.5) * S];
      const logoT = k === last - 1 ? t : 0; // 0..1 across the final stretch
      paths.forEach((p) => {
        const r = Number(p.dataset.r), wide = p.dataset.w === "1";
        const A = FLOW[r][Math.min(k, FLOW[r].length - 1)].map(toScreen);
        const B = k + 1 < last ? FLOW[r][Math.min(k + 1, FLOW[r].length - 1)].map(toScreen) : LOGO[r].map(toLogo);
        const pts = A.map((a, i) => [a[0] + (B[i][0] - a[0]) * t, a[1] + (B[i][1] - a[1]) * t] as Pt);
        p.setAttribute("d", d(pts));
        const sw = W_FLOW[r] + (W_LOGO[r] * S - W_FLOW[r]) * logoT;
        p.setAttribute("stroke-width", (wide ? sw : sw * 0.32).toFixed(1));
      });
      const f = Math.max(0, (logoT - 0.55) / 0.45);
      disc.setAttribute("cx", String(cx)); disc.setAttribute("cy", String(cy)); disc.setAttribute("r", String(S * 0.4 * (0.6 + 0.4 * f)));
      disc.style.opacity = String(f);
      word.setAttribute("transform", `translate(${cx} ${cy + S * 0.29}) scale(${S / 600})`);
      word.style.opacity = String(Math.max(0, (logoT - 0.75) / 0.25));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(paint); };
    measure();
    document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure); ro.observe(document.body);
    addEventListener("scroll", on, { passive: true }); addEventListener("resize", measure);
    return () => { ro.disconnect(); removeEventListener("scroll", on); removeEventListener("resize", measure); cancelAnimationFrame(raf); };
  }, []);

  return (
    <svg ref={svg} className="ribbons" aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <linearGradient id="rg-gold" x1="0" x2="1" y1="0" y2="0.3">
          <stop offset="0" stopColor="#8a5a1c" /><stop offset=".35" stopColor="#f7dc8f" /><stop offset=".62" stopColor="#c9963b" /><stop offset="1" stopColor="#fff1c9" />
        </linearGradient>
        <linearGradient id="rg-deep" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#6e4312" /><stop offset=".5" stopColor="#e2b354" /><stop offset="1" stopColor="#a66f22" />
        </linearGradient>
        <radialGradient id="rg-disc" cx=".42" cy=".38" r=".7">
          <stop offset="0" stopColor="#5a1520" /><stop offset=".7" stopColor="#2a080d" /><stop offset="1" stopColor="#14040a" />
        </radialGradient>
      </defs>
      <circle fill="url(#rg-disc)" style={{ opacity: 0 }} />
      <path data-r="0" data-w="1" stroke="url(#rg-gold)" opacity=".38" />
      <path data-r="2" data-w="1" stroke="url(#rg-deep)" opacity=".38" />
      <path data-r="1" data-w="1" stroke="#f4ead6" opacity=".22" />
      <path data-r="0" stroke="url(#rg-gold)" />
      <path data-r="2" stroke="url(#rg-deep)" />
      <path data-r="1" stroke="#f4ead6" />
      <g className="word" style={{ opacity: 0 }}>
        <text x="0" y="0" textAnchor="middle" className="word-z">Zivon</text>
        <rect x="-120" y="22" width="240" height="34" fill="url(#rg-gold)" />
        <text x="0" y="47" textAnchor="middle" className="word-f">FITNESS</text>
      </g>
    </svg>
  );
}
