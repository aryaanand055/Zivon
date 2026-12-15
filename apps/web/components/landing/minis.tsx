"use client";
import { useEffect, useRef } from "react";

export interface MiniSpec { seed: number; anim: string; staff?: boolean; x: number }

/** A few characters on a transparent canvas. Created when scrolled into view, released when it leaves. */
export function Minis({ people, height = 260, label }: { people: MiniSpec[]; height?: number; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current; if (!el) return;
    if (!(() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })()) return;
    if ((navigator as any).connection?.saveData) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let teardown: (() => void) | null = null, token = 0;
    const mount = async () => {
      const my = ++token;
      const THREE = await import("three");
      const Z: any = await import("../../../display/src/gym/blocky.js");
      if (my !== token || !host.current) return;
      const w = el.clientWidth || 320;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(w, height);
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 1.2));
      const sun = new THREE.DirectionalLight(0xffe4bd, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
      const cam = new THREE.PerspectiveCamera(28, w / height, 0.1, 50); cam.position.set(0, 1.5, 7.4); cam.lookAt(0, 0.95, 0);
      const chars = people.map((p) => {
        let s = p.seed; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        const o = Z.randomOptions(rnd, { premium: true }); o.accessories = []; o.dress = o.dress === "none" ? "none" : o.dress;
        if (p.staff) { o.top = "polo"; o.topColor = 0x111827; o.designColor = 0xffd23f; o.topDesign = "none"; o.dress = "none"; }
        const c = Z.buildCharacter(o, { outline: true }); c.position.x = p.x; c.rotation.y = -p.x * 0.12; scene.add(c);
        return { c, anim: p.anim, base: p.anim, until: 0 };
      });
      const click = (e: PointerEvent) => { const t = performance.now(); const i = Math.floor(Math.random() * chars.length); chars[i].anim = ["wave", "flex", "jump", "dance"][Math.floor(Math.random() * 4)]; chars[i].until = t + 2400; };
      r.domElement.addEventListener("pointerdown", click); r.domElement.style.touchAction = "pan-y";
      let raf = 0, last = performance.now(), t = 0;
      const draw = () => { for (const k of chars) { const fn = Z.ANIMS[k.anim] ?? Z.ANIMS.idle; fn(k.c.userData.J, t, k.c.userData.baseY); } r.render(scene, cam); };
      const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; for (const k of chars) if (k.until && now > k.until) { k.anim = k.base; k.until = 0; } draw(); };
      if (reduce) { t = 0.4; draw(); } else raf = requestAnimationFrame(loop);
      teardown = () => { cancelAnimationFrame(raf); r.domElement.removeEventListener("pointerdown", click); r.dispose(); r.domElement.remove(); };
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!teardown) mount(); } else { token++; teardown?.(); teardown = null; } }, { rootMargin: "120px" });
    io.observe(el);
    return () => { io.disconnect(); token++; teardown?.(); };
  }, [people, height]);
  return <div ref={host} className="minis" style={{ height }} role="img" aria-label={label} />;
}
