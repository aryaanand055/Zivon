"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { CountUp } from "./count-up";

const Preview = dynamic(() => import("./character-preview").then((m) => m.CharacterPreview), {
  ssr: false, loading: () => <div className="skel" style={{ width: "46%", height: "70%", margin: "auto", borderRadius: "40% 40% 18% 18%" }} />,
});
const POSES = ["wave", "flex", "dance", "jump"];

export interface HeroProps {
  name: string; memberCode: string; lastVisitAt: string | null; look: Record<string, unknown> | null;
  level: number; xpPct: number; coins: number; streak: number; membershipBig: number | null; membershipUnit: string;
}

/** The member's own character, standing in gold light. Tap it for a pose. */
export function AvatarHero(p: HeroProps) {
  const [anim, setAnim] = useState("idle");
  const [h, setH] = useState(420);
  const [arc, setArc] = useState(0);
  const [portal, setPortal] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pose = (name: string, ms = 2600) => { setAnim(name); clearTimeout(timer.current); timer.current = setTimeout(() => setAnim("idle"), ms); };
  const n = useRef(0);
  useEffect(() => {
    setH(Math.max(320, Math.min(470, Math.round(window.innerHeight * 0.52))));
    const a = setTimeout(() => setArc(p.xpPct), 500);
        return () => { clearTimeout(a); clearTimeout(timer.current); };
  }, [p.xpPct]);
  // one greeting once the character has stepped out of the portal
  useEffect(() => { if (!p.look) return; setPortal(true); const o = setTimeout(() => setPortal(false), 3700); const w = setTimeout(() => pose("wave", 2400), 3500); return () => { clearTimeout(w); clearTimeout(o); }; }, [!!p.look]); // eslint-disable-line react-hooks/exhaustive-deps
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <section className={"hero" + (portal ? " portal" : "")} aria-label="Your character">
      <div className="hello">
        <h1>{hello}, {p.name.split(" ")[0]}</h1>
      </div>
      <div className="stage" style={{ "--h": h } as React.CSSProperties} onClick={() => pose(POSES[n.current++ % POSES.length])}>
        <div className="fig" style={{ height: h + 20 }}>
        {p.look ? <Preview look={p.look} anim={anim} height={h} intro /> : <div className="still"><div className="skel" style={{ width: "46%", height: "70%", borderRadius: "40% 40% 18% 18%" }} /></div>}
        <svg className="ring" viewBox="0 0 200 70" fill="none" aria-hidden="true">
          <ellipse cx="100" cy="35" rx="96" ry="30" stroke="rgba(255,255,255,.12)" strokeWidth="2" />
          <ellipse cx="100" cy="35" rx="96" ry="30" stroke="#e8cd83" strokeWidth="2.5" strokeLinecap="round" pathLength={100}
            strokeDasharray={`${arc} 100`} style={{ transition: "stroke-dasharray 1.4s cubic-bezier(.22,.8,.24,1)", filter: "drop-shadow(0 0 4px rgba(232,205,131,.8))" }} />
        </svg>
        </div>
        <div className="hero-chips">
          <Link className="chip-glass l t1" href="/member/membership" onClick={(e) => e.stopPropagation()}>
            <b>{p.membershipBig == null ? "–" : <CountUp value={p.membershipBig} />}</b><span>{p.membershipBig == null ? "no active plan" : p.membershipUnit}</span></Link>
          <Link className="chip-glass r t1" href="/member/rewards" onClick={(e) => e.stopPropagation()}>
            <b><CountUp value={p.streak} /></b><span>week streak</span></Link>
          <Link className="chip-glass r t2" href="/member/rewards" onClick={(e) => e.stopPropagation()}>
            <b><CountUp value={p.coins} /></b><span>coins</span></Link>
        </div>
        <div className="badge">Level {p.level}</div>
      </div>
    </section>
  );
}
