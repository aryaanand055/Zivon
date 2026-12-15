"use client";
import { sportyOptions } from "./looks";
import { useEffect, useRef, useState } from "react";
import { STOPS } from "./content";

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * The fixed 3D backdrop. It owns one WebGL canvas; scrolling only moves the camera between stops,
 * so the page itself scrolls natively and the text stays real HTML.
 * Calls onState("ready" | "static") so the page can show a still fallback.
 */
export function GymStage({ onActive }: { onActive: (id: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"loading" | "live" | "still" | "none">("loading");
  const onActiveRef = useRef(onActive); onActiveRef.current = onActive;

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as any).connection?.saveData === true;
    const coarse = window.matchMedia("(pointer: coarse)").matches || innerWidth < 760;
    const webgl = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })();
    if (!webgl || saveData) { setMode("none"); return; }

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
      const { Gym } = await import("../../../display/src/gym/gym.js");
      const Zb: any = await import("../../../display/src/gym/blocky.js");
      const { FLOOR_GAP } = await import("../../../display/src/gym/scene.js");
      if (dead || !host.current) return;
      const el = host.current;

      const r = new THREE.WebGLRenderer({ antialias: !coarse, alpha: false, powerPreference: "high-performance" });
      r.setPixelRatio(Math.min(coarse ? 1.25 : 1.75, window.devicePixelRatio || 1));
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      r.shadowMap.enabled = !coarse; r.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e0d0b);
      const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.32;
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 0.55));
      const dl = new THREE.DirectionalLight(0xffe4bd, 2.6);
      if (!coarse) { dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); const s = dl.shadow.camera; s.left = -34; s.right = 34; s.top = 28; s.bottom = -28; s.near = 1; s.far = 90; dl.shadow.bias = -0.0004; dl.shadow.normalBias = 0.03; }
      scene.add(dl, dl.target);
      const lights: [number, number][] = coarse ? [[-6, -2], [64, 0]] : [[-9, -6], [9, -6], [-9, 4], [9, 4], [64, 0]];
      for (const [fx, fz] of lights) { const pl = new THREE.PointLight(0xffd9a0, coarse ? 70 : 48, 28, 1.5); pl.position.set(fx, 3.2, fz); scene.add(pl); }

      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
      const gym: any = new Gym(scene, { seed: 11, outline: !coarse });
      const staff = gym.addInside({ id: "desk", role: "staff", floor: 0 }); if (staff) { staff.deskStaff = true; staff.tag = "FRONT DESK"; gym.think(staff); }
      const trainer = gym.addInside({ id: "tr", role: "staff", floor: 0 }); if (trainer) { trainer.tag = "TRAINER"; gym.think(trainer); }
      for (let i = 0; i < (coarse ? 14 : 22); i++) gym.addInside({ id: "m" + i, floor: 0 });
      for (let i = 0; i < (coarse ? 5 : 8); i++) gym.addInside({ id: "u" + i, floor: 1 });
      let arrivals = 0;
      const arrive = () => { if (gym.counts().members < 34) gym.checkIn({ id: "a" + arrivals++, options: sportyOptions(Zb, gym.rnd), entrance: ["walk", "walk", "run", "jump", "dance", "pop"][arrivals % 6] }); };

      // section centres -> camera keyframes
      let centers: number[] = [];
      const measure = () => { centers = STOPS.map((s) => { const e = document.getElementById(s.id); if (!e) return 0; const b = e.getBoundingClientRect(); return b.top + scrollY + b.height / 2; }); };
      measure();
      const ro = new ResizeObserver(measure); ro.observe(document.body);

      const cur = { x: 0, z: 1, zoom: 27, shift: 0, fade: 1 };
      const goal = () => {
        const p = scrollY + innerHeight / 2; let i = 0;
        while (i < STOPS.length - 1 && p >= centers[i + 1]) i++;
        const a = STOPS[i], b = STOPS[Math.min(i + 1, STOPS.length - 1)];
        const span = (centers[Math.min(i + 1, STOPS.length - 1)] - centers[i]) || 1;
        const raw = Math.min(1, Math.max(0, (p - centers[i]) / span));
        const t = smooth((raw - 0.3) / 0.4); // hold near each section, move between them
        const lerp = (u: number, v: number) => u + (v - u) * t;
        const cross = a.floor !== b.floor ? 1 - Math.sin(Math.PI * t) * 0.92 : 1;
        return { x: lerp(a.x, b.x), z: lerp(a.z, b.z), zoom: lerp(a.zoom, b.zoom), shift: lerp(a.shift, b.shift), fade: cross, active: (t < 0.5 ? a : b).id, floor: t < 0.5 ? a.floor : b.floor };
      };

      let lastActive = "", lastArrive = 0;
      const place = (snap: boolean, dt: number) => {
        const g = goal(); const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
        cur.x += (g.x - cur.x) * k; cur.z += (g.z - cur.z) * k; cur.zoom += (g.zoom - cur.zoom) * k; cur.shift += (g.shift - cur.shift) * k; cur.fade += (g.fade - cur.fade) * k;
        const w = el.clientWidth, h = el.clientHeight, asp = w / h;
        const hz = cur.zoom * Math.max(1, (coarse ? 0.95 : 0.8) / asp);
        cam.left = -hz * asp / 2; cam.right = hz * asp / 2; cam.top = hz / 2; cam.bottom = -hz / 2; cam.updateProjectionMatrix();
        cam.position.set(cur.x + 13, 12.5, cur.z + 13.5); cam.lookAt(cur.x, 0.6, cur.z);
        const sh = coarse ? 0 : cur.shift, up = coarse ? h * 0.2 : 0; // phones: copy sits low, so lift the scene
        if (sh || up) cam.setViewOffset(w, h, -sh * w, up, w, h); else cam.clearViewOffset();
        dl.position.set(cur.x + 9, 22, cur.z + 12); dl.target.position.set(cur.x, 0, cur.z); dl.target.updateMatrixWorld();
        r.domElement.style.opacity = String(Math.max(0.05, cur.fade));
        if (g.active !== lastActive) {
          lastActive = g.active; onActiveRef.current(g.active);
          if (g.active === "welcome" && performance.now() - lastArrive > 2500) { lastArrive = performance.now(); arrive(); setTimeout(arrive, 1400); }
        }
        r.render(scene, cam);
      };

      const resize = () => { r.setSize(el.clientWidth, el.clientHeight); };
      resize(); window.addEventListener("resize", resize);
      let visible = true; const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(el);
      const frameMs = coarse ? 1000 / 40 : 0;

      if (reduce) {
        // Still mode: no walking, no easing. One frame per stop, redrawn when the section changes.
        for (let i = 0; i < 40; i++) gym.update(1 / 20);
        let ticking = false;
        const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; place(true, 0); }); };
        window.addEventListener("scroll", onScroll, { passive: true }); window.addEventListener("resize", onScroll);
        place(true, 0); setMode("still");
        cleanup = () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
      } else {
        let last = performance.now();
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (!visible || document.hidden || now - last < frameMs) return;
          const dt = Math.min(0.05, (now - last) / 1000); last = now;
          gym.update(dt); place(false, dt);
        };
        place(true, 0); raf = requestAnimationFrame(loop); setMode("live");
        cleanup = () => cancelAnimationFrame(raf);
      }
      const base = cleanup;
      cleanup = () => { base(); ro.disconnect(); io.disconnect(); window.removeEventListener("resize", resize); scene.traverse((o: any) => { o.geometry?.dispose?.(); }); r.dispose(); r.domElement.remove(); };
    })().catch(() => { if (!dead) setMode("none"); });
    return () => { dead = true; cleanup(); };
  }, []);

  return (
    <div className={"stage " + mode} aria-hidden="true">
      <div ref={host} className="stage-canvas" />
      <div className="stage-veil" />
    </div>
  );
}
