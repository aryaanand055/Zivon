"use client";
import { useEffect, useRef, useState } from "react";
import { STOPS } from "./content";
import { sportyOptions } from "./looks";

interface Cast { seed: number; anim: string; x: number; z: number; staff?: boolean }
/** Who pops out at each story beat on phones, and what they are doing. Depth (z) drives parallax. */
/** Desktop: only a few stops get characters, standing on the side opposite the copy (1 = right, -1 = left). */
const DESK_SIDE: Record<string, number> = { top: 1, welcome: -1 };
const CAST: Record<string, Cast[]> = {
  top: [{ seed: 21, anim: "wave", x: -1.7, z: -0.6 }, { seed: 8, anim: "flex", x: 0, z: 0.4 }, { seed: 44, anim: "jump", x: 1.7, z: -0.6 }],
  welcome: [{ seed: 63, anim: "wave", x: -1.1, z: 0 }, { seed: 17, anim: "dance", x: 1.1, z: 0.2 }],
  services: [], // the carousel needs the room
  trainers: [{ seed: 5, anim: "flex", x: -0.9, z: 0.3, staff: true }, { seed: 71, anim: "clap", x: 1, z: -0.3 }],
  visit: [{ seed: 63, anim: "wave", x: -0.9, z: 0 }, { seed: 17, anim: "wave", x: 0.9, z: 0.2 }],
};

/**
 * Phone version of the story: no gym, just the characters. Each beat pops its own small cast in with a
 * springy overshoot and a half turn, and the previous cast pops out. Scrolling drifts each character
 * sideways by its depth, which is the parallax. One transparent canvas, created only on phones.
 */
export function CharStage({ onActive }: { onActive: (id: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const glowA = useRef<HTMLDivElement>(null);
  const glowB = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState(true);
  const cb = useRef(onActive); cb.current = onActive;

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const webgl = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })();
    if (!webgl || (navigator as any).connection?.saveData) { setOk(false); return; }
    (async () => {
      const THREE = await import("three");
      const Z: any = await import("../../../display/src/gym/blocky.js");
      if (dead || !host.current) return;
      const el = host.current;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      const desk0 = innerWidth > 760; r.setPixelRatio(Math.min(desk0 ? 1.5 : 2, devicePixelRatio || 1)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 1.25));
      const sun = new THREE.DirectionalLight(0xffe4bd, 2.6); sun.position.set(3, 6, 5); scene.add(sun);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 1.55, 8.2); cam.lookAt(0, 0.95, 0);

      // soft gold pool of light under every character
      const pool = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,226,200,.5)"); gr.addColorStop(.5, "rgba(242,134,90,.16)"); gr.addColorStop(1, "rgba(242,134,90,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();

      const mk = (seed: number, staff?: boolean) => {
        let s = seed; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        const o = sportyOptions(Z, rnd, staff);
        return Z.buildCharacter(o, { outline: true });
      };
      const actors = Object.entries(CAST).flatMap(([stop, list]) => list.map((c, i) => {
        const body = mk(c.seed, c.staff); const g = new THREE.Group(); g.add(body); g.position.set(c.x, 0, c.z);
        const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.01; g.add(disc);
        g.visible = false; g.scale.setScalar(0.001); scene.add(g);
        return { stop, i, c, g, body, s: 0.0, v: 0, target: 0, wake: 0, t: Math.random() * 3, spin: 0 };
      }));

      const centers = () => STOPS.map((s) => { const e = document.getElementById(s.id); if (!e) return 0; const b = e.getBoundingClientRect(); return b.top + scrollY + b.height / 2; });
      let cs = centers(); const ro = new ResizeObserver(() => { cs = centers(); }); ro.observe(document.body);
      let active = ""; let now = 0;
      const pick = () => { const p = scrollY + innerHeight * 0.5; let best = 0, bd = 1e9; cs.forEach((c, i) => { const d = Math.abs(c - p); if (d < bd) { bd = d; best = i; } }); return STOPS[best].id; };
      const activate = (id: string) => {
        active = id; cb.current(id);
        for (const a of actors) {
          const on = a.stop === id && (!desk || a.stop in DESK_SIDE); a.target = on ? 1 : 0;
          a.wake = on ? now + 0.12 + a.i * 0.11 : now + a.i * 0.03; // pop-ins stagger, pop-outs are quick
          if (on) { a.g.visible = true; a.s = 0.001; a.v = 0; a.spin = Math.PI * (a.i % 2 ? 1 : -1); }
        }
      };
      let desk = desk0;
      const size = () => {
        const w = el.clientWidth, h = el.clientHeight; desk = innerWidth > 760; r.setSize(w, h); cam.aspect = w / h;
        if (desk) { cam.position.set(0, 2.0, 10.8); cam.lookAt(0, 2.15, 0); } else { cam.position.set(0, 1.55, Math.max(8.2, 4300 / w)); cam.lookAt(0, 0.95, 0); }
        cam.updateProjectionMatrix();
      };
      // where an actor stands: phones centre the cast, desktop pushes it to its side of the screen
      const baseX = (a: any) => desk ? (DESK_SIDE[a.stop] ?? 0) * 3.1 + a.c.x * 0.55 : a.c.x;
      const faceY = (a: any) => desk ? -(DESK_SIDE[a.stop] ?? 0) * 0.35 : -a.c.x * 0.1;
      size(); addEventListener("resize", size);

      const scroll = () => {
        const prog = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
        // layered glows move at different speeds
        if (glowA.current) glowA.current.style.transform = `translate3d(0, ${-scrollY * 0.06}px, 0)`;
        if (glowB.current) glowB.current.style.transform = `translate3d(0, ${-scrollY * 0.16}px, 0)`;
        return prog;
      };
      let prog = scroll(), progS = prog;
      const frame = (dt: number) => {
        now += dt; prog = scroll(); progS += (prog - progS) * (1 - Math.exp(-dt * 5));
        const id = pick(); if (id !== active) { activate(id); root.current?.setAttribute("data-on", desk ? String(DESK_SIDE[id] ?? 0) : "0"); }
        for (const a of actors) {
          if (!a.g.visible) continue;
          if (now >= a.wake) { const k = 140, c = 9.5; const acc = (a.target - a.s) * k - a.v * c; a.v += acc * dt; a.s += a.v * dt; }
          a.spin += (0 - a.spin) * (1 - Math.exp(-dt * (a.target ? 6 : 10)));
          if (a.target === 0 && a.s < 0.02 && now >= a.wake) { a.g.visible = false; a.s = 0; continue; }
          a.t += dt; const fn = Z.ANIMS[a.c.anim] ?? Z.ANIMS.idle; fn(a.body.userData.J, a.t, a.body.userData.baseY);
          const depth = a.c.z; // nearer characters drift more with scroll: parallax
          a.g.position.x = baseX(a) + Math.sin(progS * 38) * 0.35 * (0.6 + depth);
          a.g.position.y = Math.max(0, a.v) * 0.05 * (a.target ? 1 : 0);
          a.g.scale.setScalar(Math.max(0.001, a.s)); a.g.rotation.y = a.spin + faceY(a);
        }
        r.render(scene, cam);
      };

      if (reduce) {
        for (const a of actors) { a.t = 0.4; }
        const still = () => { const id = pick(); if (id !== active) { active = id; cb.current(id); } for (const a of actors) { const on = a.stop === active && (!desk || a.stop in DESK_SIDE); a.g.visible = on; a.g.scale.setScalar(1); a.g.rotation.y = faceY(a); a.g.position.x = a.c.x; const fn = Z.ANIMS[a.c.anim] ?? Z.ANIMS.idle; fn(a.body.userData.J, 0.4, a.body.userData.baseY); } r.render(scene, cam); };
        addEventListener("scroll", still, { passive: true }); still();
        cleanup = () => removeEventListener("scroll", still);
      } else {
        let last = performance.now(), visible = true;
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(el);
        const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); if (!visible || document.hidden) { last = t; return; } if (t - last < 22) return; last = t; frame(dt); };
        raf = requestAnimationFrame(loop);
        cleanup = () => { cancelAnimationFrame(raf); io.disconnect(); };
      }
      const base = cleanup;
      cleanup = () => { base(); ro.disconnect(); removeEventListener("resize", size); r.dispose(); r.domElement.remove(); };
    })().catch(() => { if (!dead) setOk(false); });
    return () => { dead = true; cleanup(); };
  }, []);

  return (
    <div ref={root} className={"cstage" + (ok ? "" : " none")} data-on="0" aria-hidden="true">
      <div ref={glowA} className="glow a" /><div ref={glowB} className="glow b" />
      <div ref={host} className="cstage-canvas" />
    </div>
  );
}
