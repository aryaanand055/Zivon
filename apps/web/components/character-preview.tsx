"use client";
import { useEffect, useRef } from "react";

export const PREVIEW_ANIMS = [["idle", "Stand"], ["wave", "Wave"], ["flex", "Flex"], ["dance", "Dance"], ["jump", "Jump"], ["celebrate", "Celebrate"]] as const;

/** A live 3D preview of a character, built by the same generator the entrance screen uses. */
export type PlaySpec = { kind: "entrance" | "exit"; id: string } | null;

export function CharacterPreview({ look, anim = "idle", height = 340, play = null, intro = false }: { look: Record<string, unknown>; anim?: string; height?: number; play?: PlaySpec; intro?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setLook(l: Record<string, unknown>): void; setAnim(a: string): void; setPlay(p: PlaySpec): void } | null>(null);
  const pending = useRef({ look, anim, play, intro });
  pending.current = { look, anim, play, intro };

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const intro0 = () => !!pending.current.intro && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const Z = await import("../../display/src/gym/blocky.js");
      if (dead || !host.current) return;
      const el = host.current;
      const w = el.clientWidth || 320;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, height);
      r.localClippingEnabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 1.1));
      const sun = new THREE.DirectionalLight(0xffe4bd, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; scene.add(floor);
      const cam = new THREE.PerspectiveCamera(30, w / height, 0.1, 50);
      cam.position.set(0, 1.35, 5.2); cam.lookAt(0, 0.95, 0);
      let ch: any = null, name = pending.current.anim, yaw = 0.5, drag = false, lastX = 0, t = 0;
      // Portal entrance: a gold portal opens in the floor, the character spins up out of it, the portal closes.
      const INTRO = intro0() ? 3.6 : 0;
      let introT = 0;
      const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const setClip = (obj: any, on: boolean) => obj.traverse((m: any) => { if (!m.material) return; for (const mt of ([] as any[]).concat(m.material)) { mt.clippingPlanes = on ? [clip] : null; mt.needsUpdate = true; } });
      const gradTex = (vertical: boolean) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
        const gr = vertical ? g.createLinearGradient(0, 128, 0, 0) : g.createRadialGradient(64, 64, 0, 64, 64, 64);
        if (vertical) { gr.addColorStop(0, "rgba(255,225,150,.7)"); gr.addColorStop(1, "rgba(255,225,150,0)"); } else { gr.addColorStop(0, "rgba(255,236,180,1)"); gr.addColorStop(.55, "rgba(232,190,100,.55)"); gr.addColorStop(1, "rgba(232,190,100,0)"); }
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
      const portal = new THREE.Group(); portal.visible = INTRO > 0; scene.add(portal);
      const addM = (geo: any, mat: any) => { const m = new THREE.Mesh(geo, mat); portal.add(m); return m; };
      const glowMat = new THREE.MeshBasicMaterial({ map: gradTex(false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const disc = addM(new THREE.CircleGeometry(1.1, 48), glowMat); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.012;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2dc9c, transparent: true });
      const ring1 = addM(new THREE.TorusGeometry(0.82, 0.035, 10, 64), ringMat); ring1.rotation.x = -Math.PI / 2; ring1.position.y = 0.02;
      const ring2 = addM(new THREE.TorusGeometry(0.98, 0.016, 8, 64), ringMat); ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.02;
      const beamMat = new THREE.MeshBasicMaterial({ map: gradTex(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const beam = addM(new THREE.CylinderGeometry(0.62, 0.8, 2.6, 40, 1, true), beamMat); beam.position.y = 1.3;
      const sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffe6a8, size: 0.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const sp = new Float32Array(30 * 3), sph = Array.from({ length: 30 }, (_, i) => ({ a: Math.random() * 6.28, r: 0.2 + Math.random() * 0.7, v: 0.6 + Math.random() * 1.2, o: Math.random() * 2 + i * 0 }));
      sparks.geometry.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sparks.frustumCulled = false; portal.add(sparks);
      const build = (l: Record<string, unknown>) => { if (ch) scene.remove(ch); ch = Z.buildCharacter(l, { outline: true }); scene.add(ch); if (introT < INTRO) setClip(ch, true); };
      build(pending.current.look);
      let playing: PlaySpec = pending.current.play;
      const mk = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const setCam = () => { if (playing) { cam.position.set(0, 1.5, 8.4); cam.lookAt(0, 0.9, 0); } else { cam.position.set(0, 1.35, 5.2); cam.lookAt(0, 0.95, 0); } };
      setCam();
      api.current = { setLook: build, setAnim: (a) => { name = a; t = 0; },
        setPlay: (p) => { playing = p; t = 0; if (p) { introT = INTRO; portal.visible = false; if (ch) setClip(ch, false); } setCam(); if (!p && ch) { ch.position.set(0, 0, 0); ch.scale.set(1, 1, 1); ch.visible = true; } } };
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
        if (INTRO && introT < INTRO + dt) {
          introT += dt;
          const u = introT;
          const open = Math.min(1, u / 0.55), rise = Math.min(1, Math.max(0, (u - 0.5) / 2.1)), close = Math.min(1, Math.max(0, (u - 2.7) / 0.9));
          const eo = (x: number) => 1 - Math.pow(1 - x, 3), er = eo(rise);
          portal.visible = close < 1;
          const sc = eo(open) * (1 - close * close);
          portal.scale.set(sc, 1, sc);
          ring1.rotation.z = u * 2.4; ring2.rotation.z = -u * 1.6;
          const pulse = 0.85 + 0.15 * Math.sin(u * 9);
          glowMat.opacity = pulse * (1 - close); ringMat.opacity = 1 - close;
          beamMat.opacity = Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.3) / 2.6)))) * 0.4;
          for (let i = 0; i < 30; i++) { const q = sph[i]; const life = ((u * q.v + q.o) % 2) / 2; sp[i * 3] = Math.cos(q.a + u) * q.r; sp[i * 3 + 1] = life * 2.2; sp[i * 3 + 2] = Math.sin(q.a + u) * q.r; }
          (sparks.geometry.attributes.position as any).needsUpdate = true;
          if (ch) {
            ch.position.y = -2.0 * (1 - er);
            ch.userData.introSpin = (1 - er) * Math.PI * 5;
            if (introT >= INTRO) { setClip(ch, false); ch.position.y = 0; ch.userData.introSpin = 0; portal.visible = false; }
          }
        }
        if (ch && playing) {
          const spec = ((playing.kind === "entrance" ? Z.ENTRANCES : Z.EXITS) as Record<string, { dur(P: unknown): number; fn(c: unknown, t: number, P: unknown): void }>)[playing.id];
          const P = playing.kind === "entrance" ? { from: mk(-2.8, 0, 1.0), to: mk(0, 0, 0), face: 0.5 } : { from: mk(0, 0, 0), to: mk(2.8, 0, -1.0), face: 0.5 };
          if (spec) { const total = spec.dur(P) + 0.9; if (t > total) t = 0; spec.fn(ch, t, P); ch.rotation.y += yaw - 0.5; }
        } else if (ch) { ch.rotation.y = yaw + (ch.userData.introSpin || 0); const known = name in (Z.ANIMS as object); Z.playBlended(ch.userData.J, known ? name : "idle", t, ch.userData.baseY, dt); }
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
