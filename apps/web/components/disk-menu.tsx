"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DiskGroup { title: string; links: { href: string; label: string }[] }
interface Props { groups: DiskGroup[]; isCurrent: (href: string) => boolean; onOpenChange?: (open: boolean) => void }

const R1 = 172;            // first disc (categories)
const R2 = 285;            // outer ring (pages)
// Category names are left-aligned in an even column that follows the curve of the hub: [x of left edge, y of centre] from the corner.
const LAB: [number, number][] = [[80, 26], [72, 64], [54, 102], [26, 140]];
const ANG = [12, 35, 50, 72];  // direction of each category, used for the tick and for centring its pages
const pol = (r: number, a: number) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)] as const;

/** Corner disk menu: a cream hub that spins open to four categories; hovering a category opens a slim outer ring of page names. */
export function DiskMenu({ groups, isCurrent, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const outer = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Record<string, [number, number]>>({});

  const items = groups.map((g, k) => ({ ...g, k, entries: [...g.links.map((l) => ({ kind: "link" as const, ...l }))]  }));

  const setO = (v: boolean) => { setOpen(v); onOpenChange?.(v); };
  const enter = () => { clearTimeout(timer.current); setO(true); };
  const leave = (ms = 380) => { clearTimeout(timer.current); timer.current = setTimeout(() => { timer.current = undefined; setO(false); setHot(null); }, ms); };
  const pick = (k: number | null) => { clearTimeout(timer.current); timer.current = undefined; setHot(k); };
  const unpick = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { timer.current = undefined; setHot(null); }, 320); };

  // Safe triangle: while the pointer heads from the open category toward its pages, ignore the other categories it crosses on the way.
  const pos = useRef<{ x: number; y: number; px: number; py: number }>({ x: 0, y: 0, px: 0, py: 0 });
  // px,py is the last point where the pointer was still on the open category, which is where the triangle starts.
  const track = (e: React.MouseEvent) => { const c = pos.current; c.x = e.clientX; c.y = e.clientY; if ((e.target as HTMLElement).closest?.(".dk-lab.hot")) { c.px = e.clientX; c.py = e.clientY; } };
  const inSafeTriangle = () => {
    if (hot === null || !outer.current) return false;
    const els = Array.from(outer.current.querySelectorAll<HTMLElement>(`[data-k="${hot}"]`)); if (!els.length) return false;
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    els.forEach((el) => { const q = el.getBoundingClientRect(); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); });
    const { x, y, px, py } = pos.current;
    // convex hull of the start point and the page list's box: everything between where the pointer was and where it is heading
    const pts: [number, number][] = [[px, py], [l - 8, t - 12], [r + 8, t - 12], [r + 8, b + 12], [l - 8, b + 12]];
    pts.sort((m, n) => m[0] - n[0] || m[1] - n[1]);
    const cr = (o: number[], p: number[], q: number[]) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    const hull: [number, number][] = [];
    for (const pt of pts) { while (hull.length >= 2 && cr(hull[hull.length - 2], hull[hull.length - 1], pt) <= 0) hull.pop(); hull.push(pt); }
    const lo = hull.length + 1;
    for (let i = pts.length - 2; i >= 0; i--) { const pt = pts[i]; while (hull.length >= lo && cr(hull[hull.length - 2], hull[hull.length - 1], pt) <= 0) hull.pop(); hull.push(pt); }
    hull.pop();
    return hull.every((h, i) => cr(h, hull[(i + 1) % hull.length], [x, y]) >= 0);
  };
  // Inside that zone a different category is not opened straight away: it only opens if the pointer rests on it, so sweeping across it toward the pages never switches.
  const dwell = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pickLabel = (k: number) => {
    clearTimeout(dwell.current);
    if (hot !== null && k !== hot && inSafeTriangle()) { clearTimeout(timer.current); dwell.current = setTimeout(() => pick(k), 280); return; }
    pick(k);
  };

  // Lay the page names of the hot category along the outer ring, then measure each name so it sits fully inside the ring.
  useLayoutEffect(() => {
    if (hot === null || !outer.current) return;
    const g = items[hot]; if (!g) return;
    const nodes = Array.from(outer.current.querySelectorAll<HTMLElement>(`[data-k="${hot}"]`));
    const n = g.entries.length, step = 12.5, rm = (R1 + R2) / 2;
    const ws = nodes.map((el) => el.offsetWidth + 14), hs = nodes.map((el) => el.offsetHeight);
    // widest names must stay on screen: a wide name near the top of the disc would run off the left edge, so cap its angle
    const amax = ws.map((w) => Math.min(84, (Math.acos(Math.min(1, (w / 2 + 8) / rm)) * 180) / Math.PI));
    // angles from the bottom up, keeping at least ~28px between names vertically so they never overlap
    const layout = (start: number) => { const out: number[] = []; let prevY = -1e9;
      for (let j = 0; j < n; j++) { let a = start + j * step; const minY = prevY + Math.max(28, hs[j] + 10);
        if (rm * Math.sin((a * Math.PI) / 180) < minY) a = (Math.asin(Math.min(1, minY / rm)) * 180) / Math.PI;
        out.push(a); prevY = rm * Math.sin((a * Math.PI) / 180); } return out; };
    let a0 = ANG[hot] - ((n - 1) * step) / 2;
    for (let i = 0; i < 4; i++) { const angs = layout(Math.max(6, a0)); const over = Math.max(0, ...angs.map((x, j) => x - amax[j])); if (over <= 0.2) break; a0 -= over; }
    const angs = layout(Math.max(6, a0));
    const next: Record<string, [number, number]> = {};
    nodes.forEach((_, j) => {
      const w = ws[j], h = hs[j], ang = angs[j];
      let best = rm;
      for (let r = R1 + 14; r <= R2 - 10; r += 2) {
        const [x, y] = pol(r, ang);
        const farR = Math.hypot(x + w / 2, y + h / 2), nearR = Math.hypot(x - w / 2, y - h / 2);
        if (nearR >= R1 + 8 && farR <= R2 - 8 && x - w / 2 >= 6) { best = r; break; }
      }
      next[`${hot}-${j}`] = pol(best, ang) as unknown as [number, number];
    });
    setPlace((p) => ({ ...p, ...next }));
  }, [hot, items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // The menu stays while the pointer is anywhere inside its circle, even over empty parts. It closes only once the pointer is outside it.
  const hotNow = useRef<number | null>(null); hotNow.current = hot;
  useEffect(() => {
    if (!open) return;
    const mv = (e: MouseEvent) => {
      pos.current.x = e.clientX; pos.current.y = e.clientY;
      const R = (hotNow.current !== null ? 285 : 172) + 6;
      if (Math.hypot(e.clientX, window.innerHeight - e.clientY) <= R) { clearTimeout(timer.current); timer.current = undefined; }
      else if (!timer.current) leave();
    };
    window.addEventListener("mousemove", mv);
    return () => window.removeEventListener("mousemove", mv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setO(false); setHot(null); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <nav className={"dk" + (open ? " open" : "") + (hot !== null ? " has" : "")} aria-label="Main menu" onMouseEnter={enter} onMouseMove={track} onMouseLeave={() => leave()} onFocus={enter} onBlur={() => leave(200)}>
      <button type="button" className="dk-hub" aria-expanded={open} aria-label="Menu" onClick={() => (open ? (setO(false), setHot(null)) : enter())}>
        <span className="t1">Menu</span><span className="t2">Z</span></button>
      <div className="dk-d1" /><div className="dk-d2" />
      {hot !== null && (() => { const deg = ANG[hot]; return <i className="dk-tick" style={{ transform: `rotate(${-deg}deg)` }} />; })()}
      {items.map((g) => {
        const [x, y] = LAB[g.k] ?? LAB[LAB.length - 1];
        const here = g.links.some((l) => isCurrent(l.href));
        return (<div key={g.title} className="dk-arm" style={{ transitionDelay: open ? `${g.k * 80 + 120}ms` : "0ms" }}>
          <span role="button" aria-haspopup="true" aria-expanded={hot === g.k} tabIndex={0} className={"dk-lab" + (hot === g.k ? " hot" : "") + (here ? " here" : "")} style={{ left: x, bottom: y }}
            onMouseEnter={() => pickLabel(g.k)} onMouseLeave={() => { clearTimeout(dwell.current); unpick(); }} onFocus={() => pick(g.k)} onClick={() => pick(hot === g.k ? null : g.k)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(hot === g.k ? null : g.k); } }}>{g.title}</span></div>);
      })}
      <div ref={outer} className="dk-outer">
        {items.map((g) => g.entries.map((e, j) => {
          const shown = hot === g.k, p = place[`${g.k}-${j}`] ?? [0, 0];
          const style = { left: p[0], bottom: p[1], transitionDelay: shown ? `${j * 45}ms` : "0ms" } as React.CSSProperties;
          const common = { "data-k": g.k, style, onMouseEnter: () => pick(g.k), onMouseLeave: unpick, className: "dk-pg" + (shown ? " show" : "") + (e.kind === "link" && isCurrent(e.href) ? " cur" : "") };
          return <Link key={g.k + e.href} href={e.href} tabIndex={shown ? 0 : -1} {...common}>{e.label}</Link>;
        }))}
      </div>
    </nav>
  );
}
