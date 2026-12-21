"use client";
import { useEffect, useRef } from "react";

export const PREVIEW_ANIMS = [["idle", "Stand"], ["wave", "Wave"], ["flex", "Flex"], ["dance", "Dance"], ["jump", "Jump"], ["celebrate", "Celebrate"]] as const;

/** A live 3D preview of a character, built by the same generator the entrance screen uses. */
export type PlaySpec = { kind: "entrance" | "exit"; id: string } | null;

export function CharacterPreview({ look, anim = "idle", height = 340, play = null }: { look: Record<string, unknown>; anim?: string; height?: number; play?: PlaySpec }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setLook(l: Record<string, unknown>): void; setAnim(a: string): void; setPlay(p: PlaySpec): void } | null>(null);
  const pending = useRef({ look, anim, play });
  pending.current = { look, anim, play };

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const Z = await import("../../display/src/gym/blocky.js");
      if (dead || !host.current) return;
      const el = host.current;
      const w = el.clientWidth || 320;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, height);
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 1.1));
      const sun = new THREE.DirectionalLight(0xffe4bd, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; scene.add(floor);
      const cam = new THREE.PerspectiveCamera(30, w / height, 0.1, 50);
      cam.position.set(0, 1.35, 5.2); cam.lookAt(0, 0.95, 0);
      let ch: any = null, name = pending.current.anim, yaw = 0.5, drag = false, lastX = 0, t = 0;
      const build = (l: Record<string, unknown>) => { if (ch) scene.remove(ch); ch = Z.buildCharacter(l, { outline: true }); scene.add(ch); };
      build(pending.current.look);
      let playing: PlaySpec = pending.current.play;
      const mk = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const setCam = () => { if (playing) { cam.position.set(0, 1.5, 8.4); cam.lookAt(0, 0.9, 0); } else { cam.position.set(0, 1.35, 5.2); cam.lookAt(0, 0.95, 0); } };
      setCam();
      api.current = { setLook: build, setAnim: (a) => { name = a; t = 0; },
        setPlay: (p) => { playing = p; t = 0; setCam(); if (!p && ch) { ch.position.set(0, 0, 0); ch.scale.set(1, 1, 1); ch.visible = true; } } };
      const down = (e: PointerEvent) => { drag = true; moved = 0; lastX = e.clientX; r.domElement.setPointerCapture(e.pointerId); };
      let moved = 0;
      const move = (e: PointerEvent) => { if (drag) { const dx = e.clientX - lastX; yaw += dx * 0.012; moved += Math.abs(dx); lastX = e.clientX; } };
      const swallow = (e: Event) => { if (moved > 6) { e.stopPropagation(); } moved = 0; };
      el.addEventListener("click", swallow, true);
      const up = () => { drag = false; };
      r.domElement.addEventListener("pointerdown", down); r.domElement.addEventListener("pointermove", move); r.domElement.addEventListener("pointerup", up);
      r.domElement.style.touchAction = "pan-y"; r.domElement.style.cursor = "grab";
      let visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }); io.observe(el);
      let last = performance.now();
      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (!visible || document.hidden) { raf = requestAnimationFrame(loop); return; }
        t += dt;
        if (ch && playing) {
          const spec = ((playing.kind === "entrance" ? Z.ENTRANCES : Z.EXITS) as Record<string, { dur(P: unknown): number; fn(c: unknown, t: number, P: unknown): void }>)[playing.id];
          const P = playing.kind === "entrance" ? { from: mk(-2.8, 0, 1.0), to: mk(0, 0, 0), face: 0.5 } : { from: mk(0, 0, 0), to: mk(2.8, 0, -1.0), face: 0.5 };
          if (spec) { const total = spec.dur(P) + 0.9; if (t > total) t = 0; spec.fn(ch, t, P); ch.rotation.y += yaw - 0.5; }
        } else if (ch) { ch.rotation.y = yaw; const known = name in (Z.ANIMS as object); Z.playBlended(ch.userData.J, known ? name : "idle", t, ch.userData.baseY, dt); }
        r.render(scene, cam); raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const onResize = () => { const nw = el.clientWidth; if (nw) { r.setSize(nw, height); cam.aspect = nw / height; cam.updateProjectionMatrix(); } };
      window.addEventListener("resize", onResize);
      cleanup = () => { io.disconnect(); cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); r.dispose(); r.domElement.remove(); };
    })();
    return () => { dead = true; cleanup(); api.current = null; };
  }, [height]);

  useEffect(() => { api.current?.setLook(look); }, [look]);
  useEffect(() => { api.current?.setAnim(anim); }, [anim]);
  useEffect(() => { api.current?.setPlay(play); }, [play?.kind, play?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} style={{ width: "100%", height }} aria-label="Your character, drag to turn" role="img" />;
}
