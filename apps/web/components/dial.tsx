"use client";
import { useEffect, useState } from "react";

export type RingKey = "floor" | "members" | "money";
interface Seg { pct: number; color: string; label: string }
interface Ring { key: RingKey; r: number; title: string; big: string; small: string; segs: Seg[]; href: string }

/** Three concentric rings: floor, memberships, money. Hover a ring (or its row beside it) to lift it and dim the rest. */
export function Dial({ rings, hot, setHot, go }: { rings: Ring[]; hot: RingKey | null; setHot: (k: RingKey | null) => void; go: (href: string) => void }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  const shown = rings.find((r) => r.key === hot) ?? null;
  return (
    <svg className="dial" viewBox="0 0 400 400" role="img" aria-label="Floor, memberships and money at a glance">
      <g transform="translate(200 200)">
        {rings.map((ring, i) => {
          const dim = hot && hot !== ring.key;
          const lift = hot === ring.key;
          const w = lift ? 30 : 22;
          let off = 0;
          return (
            <g key={ring.key} className="ring" style={{ opacity: dim ? 0.25 : 1 }} tabIndex={0} role="link" aria-label={`${ring.title}: ${ring.big} ${ring.small}`}
              onMouseEnter={() => setHot(ring.key)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(ring.key)} onBlur={() => setHot(null)}
              onClick={() => go(ring.href)} onKeyDown={(e) => { if (e.key === "Enter") go(ring.href); }}>
              <circle r={ring.r} className="track" strokeWidth={w} pathLength={100} />
              {ring.segs.map((s, j) => {
                const el = (
                  <circle key={j} r={ring.r} fill="none" stroke={s.color} strokeWidth={w} pathLength={100} transform="rotate(-90)"
                    strokeDasharray={`${on ? Math.max(s.pct - 0.6, 0) : 0} 100`} strokeDashoffset={-off}
                    style={{ transition: `stroke-dasharray .9s cubic-bezier(.2,.7,.2,1) ${i * 0.12 + j * 0.08}s, stroke-width .2s` }} />
                );
                off += s.pct; return el;
              })}
              {/* wide invisible stroke so the whole band is the hover target */}
              <circle r={ring.r} fill="none" stroke="transparent" strokeWidth={36} />
            </g>
          );
        })}
        <text y={shown ? -14 : -4} textAnchor="middle" className="dial-small">{shown ? shown.title : "Today"}</text>
        <text y={shown ? 18 : 24} textAnchor="middle" className="dial-big">{shown ? shown.big : rings[0]?.big}</text>
        <text y={shown ? 38 : 44} textAnchor="middle" className="dial-small">{shown ? shown.small : rings[0]?.small}</text>
      </g>
    </svg>
  );
}
