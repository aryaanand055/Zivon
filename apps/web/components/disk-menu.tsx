"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DiskGroup { title: string; links: { href: string; label: string }[] }
interface Props { groups: DiskGroup[]; isCurrent: (href: string) => boolean; onLogout: () => void; userName: string; onOpenChange?: (open: boolean) => void }

const R1 = 172;            // first disc (categories)
const R2 = 305;            // outer ring (pages)
const LABEL_R = 118;       // where category names sit on the first disc
const ANG = [7, 30, 53, 76];
const pol = (r: number, a: number) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)] as const;

/** Corner disk menu: a cream hub that spins open to four categories; hovering a category opens a slim outer ring of page names. */
export function DiskMenu({ groups, isCurrent, onLogout, userName, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const outer = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Record<string, [number, number]>>({});

  const items = groups.map((g, k) => ({ ...g, k, entries: [...g.links.map((l) => ({ kind: "link" as const, ...l })), ...(k === groups.length - 1 ? [{ kind: "out" as const, href: "", label: "Log out" }] : [])] }));

  const setO = (v: boolean) => { setOpen(v); onOpenChange?.(v); };
  const enter = () => { clearTimeout(timer.current); setO(true); };
  const leave = (ms = 380) => { clearTimeout(timer.current); timer.current = setTimeout(() => { setO(false); setHot(null); }, ms); };
  const pick = (k: number | null) => { clearTimeout(timer.current); setHot(k); };
  const unpick = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setHot(null), 150); };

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

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setO(false); setHot(null); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <nav className={"dk" + (open ? " open" : "") + (hot !== null ? " has" : "")} aria-label="Staff" onMouseEnter={enter} onMouseLeave={() => leave()} onFocus={enter} onBlur={() => leave(200)}>
      <button type="button" className="dk-hub" aria-expanded={open} aria-label="Menu" onClick={() => (open ? (setO(false), setHot(null)) : enter())}>
        <span className="t1">Menu</span><span className="t2">Z</span></button>
      <div className="dk-d1" /><div className="dk-d2" />
      {hot !== null && (() => { const [x, y] = pol(R1, ANG[hot]); const deg = ANG[hot]; return <i className="dk-tick" style={{ transform: `rotate(${-deg}deg)` }} data-x={x} data-y={y} />; })()}
      {items.map((g) => {
        const [x, y] = pol(LABEL_R, ANG[g.k]);
        const here = g.links.some((l) => isCurrent(l.href));
        return (<div key={g.title} className="dk-arm" style={{ transitionDelay: `${g.k * 80 + 120}ms` }}>
          <span role="button" tabIndex={0} className={"dk-lab" + (hot === g.k ? " hot" : "") + (here ? " here" : "")} style={{ left: x, bottom: y }}
            onMouseEnter={() => pick(g.k)} onMouseLeave={unpick} onFocus={() => pick(g.k)} onClick={() => pick(hot === g.k ? null : g.k)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(hot === g.k ? null : g.k); } }}>{g.title}</span></div>);
      })}
      <div ref={outer} className="dk-outer">
        {items.map((g) => g.entries.map((e, j) => {
          const shown = hot === g.k, p = place[`${g.k}-${j}`] ?? [0, 0];
          const style = { left: p[0], bottom: p[1], transitionDelay: shown ? `${j * 45}ms` : "0ms" } as React.CSSProperties;
          const common = { "data-k": g.k, style, onMouseEnter: () => pick(g.k), onMouseLeave: unpick, className: "dk-pg" + (shown ? " show" : "") + (e.kind === "link" && isCurrent(e.href) ? " cur" : "") };
          return e.kind === "link"
            ? <Link key={g.k + e.href} href={e.href} tabIndex={shown ? 0 : -1} {...common}>{e.label}</Link>
            : <span key={g.k + "out"} role="button" tabIndex={shown ? 0 : -1} {...common} onClick={onLogout} onKeyDown={(ev) => { if (ev.key === "Enter") onLogout(); }}>{e.label}</span>;
        }))}
      </div>
    </nav>
  );
}
