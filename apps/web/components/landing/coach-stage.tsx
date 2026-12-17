"use client";
import { useEffect, useRef, useState } from "react";

/** The coaches take turns: one walks in, a second joins, the first steps out, the next one comes in, and so on. Two at most on stage. */
const PEOPLE = [
  { src: "/coach-1.webp", w: 312, h: 1074, scale: 1 },
  { src: "/coach-2.webp", w: 386, h: 1100, scale: 1 },
  { src: "/coach-3.webp", w: 812, h: 1100, scale: 0.8 },
];
type St = { slot: 0 | 1; state: "off" | "in" | "out" };

export function CoachStage() {
  const host = useRef<HTMLDivElement>(null);
  const [st, setSt] = useState<St[]>(PEOPLE.map((_, i) => ({ slot: (i % 2) as 0 | 1, state: "off" })));
  useEffect(() => {
    const el = host.current; if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setSt([{ slot: 0, state: "in" }, { slot: 1, state: "in" }, { slot: 0, state: "off" }]); return; }
    const shown: number[] = [], slotOf = [0, 1, 0] as (0 | 1)[];
    let next = 0, timer = 0, run = false;
    const timers: number[] = [];
    const set = (i: number, s: St["state"]) => setSt((p) => p.map((x, k) => (k === i ? { slot: slotOf[i], state: s } : x)));
    const step = () => {
      if (shown.length < 2) {
        const used = shown.map((i) => slotOf[i]); slotOf[next] = used.includes(0) ? 1 : 0;
        shown.push(next); set(next, "in"); next = (next + 1) % PEOPLE.length;
      } else {
        const i = shown.shift()!; set(i, "out"); timers.push(window.setTimeout(() => set(i, "off"), 900));
      }
      timer = window.setTimeout(step, shown.length < 2 ? 1500 : 2600);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !run) { run = true; timer = window.setTimeout(step, 300); }
      else if (!e.isIntersecting && run) { run = false; clearTimeout(timer); }
    }, { threshold: 0.25 });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(timer); timers.forEach(clearTimeout); };
  }, []);
  return (
    <div ref={host} className="coach-img coach-stage" role="img" aria-label="Zivon coaches">
      {PEOPLE.map((p, i) => (
        <img key={p.src} className={"cf " + st[i].state} data-slot={st[i].slot} src={p.src} alt="" width={p.w} height={p.h} loading="lazy" style={{ ["--s" as string]: p.scale }} />
      ))}
    </div>
  );
}
