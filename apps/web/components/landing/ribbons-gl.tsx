"use client";
import { useEffect, useRef, useState } from "react";
import { Ribbons, FLOW, LOGO, WIDTH, TURNS, PHASE, SPEED, LW, LH, bezierSamples, ease, lerp, clamp01, type Pt } from "./ribbons";

/**
 * The same three ribbons as ribbons.tsx, but real: each is a subdivided cloth strip in three.js, lit with physically
 * based gold (metal, satin roughness) in a studio environment, so highlights, folds and shadows come from the light and
 * the surface normals, not from painted gradients. The strip is cupped across its width and rippled along it, and its
 * edges flutter, which is what makes satin catch the light unevenly. Where WebGL is unavailable the 2D version is used.
 */
const M = 170, C = 16; // rows along, columns across

export function RibbonsGL() {
  const [mode, setMode] = useState<"gl" | "2d" | null>(null);
  useEffect(() => {
    try { const c = document.createElement("canvas"); setMode(c.getContext("webgl2") || c.getContext("webgl") ? "gl" : "2d"); } catch { setMode("2d"); }
    if ((navigator as any).connection?.saveData) setMode("2d");
  }, []);
  if (mode === null) return null;
  return mode === "gl" ? <Scene onFail={() => setMode("2d")} /> : <Ribbons />;
}

function Scene({ onFail }: { onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null), img = useRef<HTMLImageElement>(null);

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
      if (dead || !host.current) return;
      const el = host.current;
      let r: any;
      try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch { onFail(); return; }
      r.setClearColor(0x000000, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      const pm = new THREE.PMREMGenerator(r); const env = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = env; (scene as any).environmentIntensity = 0.55;
      const key = new THREE.DirectionalLight(0xfff0d0, 3.2); key.position.set(-700, 260, 260); scene.add(key);
      const rim = new THREE.DirectionalLight(0xffc27a, 0.9); rim.position.set(700, -200, 300); scene.add(rim);
      const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -3000, 3000); cam.position.z = 1000;

      const gold = new THREE.MeshPhysicalMaterial({ color: 0xe0ad4a, metalness: 1, roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.35, side: THREE.DoubleSide, transparent: true });
      const white = new THREE.MeshPhysicalMaterial({ color: 0xf6efe2, metalness: 0.0, roughness: 0.42, sheen: 1, sheenColor: new THREE.Color(0xfff6e0), sheenRoughness: 0.4, side: THREE.DoubleSide, transparent: true });
      // Real satin footage (Mixkit, free licence) plays on the ribbon surface; the PBR lighting still adds shine and folds on top.
      const vid = document.createElement("video");
      vid.src = "/media/satin.mp4"; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = "auto"; vid.crossOrigin = "anonymous";
      const vtex = new THREE.VideoTexture(vid); vtex.colorSpace = THREE.SRGBColorSpace; vtex.wrapS = vtex.wrapT = THREE.MirroredRepeatWrapping;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) vid.play().catch(() => {});
      for (const m of [gold]) { m.map = vtex; m.color.set(0xffe8c0); m.metalness = 0; m.roughness = 0.72; m.clearcoat = 0; m.sheen = 0.9; m.sheenColor = new THREE.Color(0xffc870); m.sheenRoughness = 0.55; m.needsUpdate = true; }
      const mats = [gold, white, gold.clone()];
      mats[2].map = vtex; white.roughness = 0.7; white.sheen = 0.6;
      const meshes = [0, 1, 2].map((i) => {
        const g = new THREE.BufferGeometry(), n = (M + 1) * (C + 1);
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const uv = new Float32Array(n * 2);
        for (let a = 0; a <= M; a++) for (let b = 0; b <= C; b++) { const q = a * (C + 1) + b; uv[q * 2] = b / C; uv[q * 2 + 1] = (a / M) * 1.6 + i * 0.37; }
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        const idx: number[] = [];
        for (let a = 0; a < M; a++) for (let b = 0; b < C; b++) { const i0 = a * (C + 1) + b, i1 = i0 + 1, i2 = i0 + C + 1, i3 = i2 + 1; idx.push(i0, i2, i1, i1, i2, i3); }
        g.setIndex(idx);
        const m = new THREE.Mesh(g, mats[i]); m.frustumCulled = false; m.renderOrder = [0, 2, 1][i]; scene.add(m); return m;
      });

      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let anchors: number[] = [], w = 1, h = 1, last = 0, vis = true, twistAcc = 0, lastY = scrollY, scrollV = 0;
      const measure = () => {
        w = innerWidth; h = innerHeight; r.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); r.setSize(w, h);
        cam.left = 0; cam.right = w; cam.top = 0; cam.bottom = -h; cam.updateProjectionMatrix();
        anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-rk]")).map((a) => {
          const rr = a.getBoundingClientRect(), top = rr.top + scrollY; return a.dataset.rk === "end" ? top + rr.height - h : top - h * 0.35;
        }).map((v, i, arr) => Math.max(v, i ? arr[i - 1] + 1 : 0)); anchors[0] = 0;
      };

      const LANE = [0, 0, 0], TH = [0.06, 0.95, 1.52, -0.62, 0.3, -1.05, 0.12];
      const T = new THREE.Vector3(), Wv = new THREE.Vector3(), Nv = new THREE.Vector3();
      const draw = (time: number) => {
        const nA = anchors.length - 1; if (nA < 1) return;
        const y = scrollY; let k = 0; while (k < nA - 1 && y >= anchors[k + 1]) k++;
        const t = ease(clamp01((y - anchors[k]) / Math.max(1, anchors[k + 1] - anchors[k])));
        const logoT = k === nA - 1 ? t : 0, L = ease(clamp01(logoT / 0.8)), F = ease(clamp01((logoT - 0.62) / 0.38));
        const kw = Math.min(w * 0.86, h * 0.86 * LW / LH, 880) / LW, lx = w / 2 - (LW / 2) * kw, ly = h / 2 - (LH / 2) * kw, wob = reduce ? 0 : 1, tm = time * 0.001;
        [0, 1, 2].forEach((ri) => {
          const A = FLOW[ri][Math.min(k, FLOW[ri].length - 1)], B = k + 1 < nA ? FLOW[ri][Math.min(k + 1, FLOW[ri].length - 1)] : null;
          const pts = A.map((a, i) => {
            const last = A.length - 1, kt = k + (B ? t : 0);
            // Flow phase: three parallel lanes that turn together about the screen centre (so they never cross) through a different direction in each section;
            // every ribbon runs in from beyond one edge to beyond the other.
            const th = lerp(TH[Math.min(k, TH.length - 1)], TH[Math.min(k + 1, TH.length - 1)], B ? t : 0), dx = Math.cos(th), dy = Math.sin(th);
            const sp = Math.min(Math.max(0.3 * Math.min(w, h * 1.3), 120), 300) * (ri - 1), wig = 0.07 * Math.min(w, h) * Math.sin(i * 1.5 + kt * 2.1 + ri * 2.3), sc = lerp(-0.68, 0.68, i / last) * Math.hypot(w, h);
            const fl: Pt = [w / 2 + dx * sc - dy * (sp + wig), h / 2 + dy * sc + dx * (sp + wig)];
            const tg: Pt = [lx + LOGO[ri][i][0] * kw, ly + LOGO[ri][i][1] * kw];
            return [lerp(fl[0], tg[0], L), lerp(fl[1], tg[1], L) + (1 - L) * (LANE[ri] * h + wob * Math.sin(tm * 0.9 + i * 0.9 + ri * 2) * h * 0.02)] as Pt;
          });
          const S = bezierSamples(pts, M), wf = WIDTH[ri].flow * (ri === 1 ? 2.4 : 1.5) * Math.min(1, w / 900 + 0.35);
          const pos = (meshes[ri].geometry.getAttribute("position") as any);
          for (let i = 0; i <= M; i++) {
            const u = i / M, p = S[i], q = S[Math.min(M, i + 1)], o = S[Math.max(0, i - 1)];
            T.set(q[0] - o[0], -(q[1] - o[1]), 0).normalize();
            const phi = PHASE[ri] + u * TURNS[ri] * Math.PI * 2 + twistAcc * SPEED[ri] * wob;
            const cs = Math.cos(phi) * (1 - L) + L, sn = Math.sin(phi) * (1 - L);
            Wv.set(-T.y * cs, T.x * cs, sn).normalize();            // width direction, twisted about the tangent
            Nv.crossVectors(T, Wv).normalize();                        // surface normal
            const prof = Math.pow(Math.sin(Math.PI * clamp01(u)), 0.45);
            const wid = lerp(wf * prof, WIDTH[ri].logo(u) * kw * 1.0, L);
            const rip = (1 - L) * wid * 0.07 * Math.sin(u * 15 + tm * 1.6 + ri) + (1 - L) * wid * 0.04 * Math.sin(u * 37 - tm * 2.3);
            for (let j = 0; j <= C; j++) {
              const c = j / C - 0.5, cup = c * c * wid * 0.55 * (1 - L * 0.7), edge = Math.pow(Math.abs(c) * 2, 3) * (1 - L) * wid * 0.06 * Math.sin(u * 28 + tm * 2.1 + j);
              const pl = (1 - L) * wid * (0.1 * Math.sin(c * 9 + u * 11 + PHASE[ri] + tm * 0.5) + 0.05 * Math.sin(c * 21 - u * 17 + tm * 0.8)) * (1 - Math.abs(Math.sin(phi)) * 0.5);
              const o2 = (rip + cup + edge + pl);
              pos.setXYZ(i * (C + 1) + j, p[0] + Wv.x * wid * c + Nv.x * o2, -p[1] + Wv.y * wid * c + Nv.y * o2, Wv.z * wid * c + Nv.z * o2);
            }
          }
          pos.needsUpdate = true; meshes[ri].geometry.computeVertexNormals();
          mats[ri].opacity = 1 - F;
        });
        r.render(scene, cam);
        if (img.current) { const s = img.current.style; s.opacity = String(F); s.left = lx + "px"; s.top = ly + "px"; s.width = LW * kw + "px"; s.height = LH * kw + "px"; }
      };
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!vis || document.hidden || now - last < 22) return;
        const dt = Math.min(60, now - last || 16); last = now;
        const dy = scrollY - lastY; lastY = scrollY; scrollV = scrollV * 0.9 + dy * 0.1; twistAcc += dt * 0.001 + scrollV * 0.012;
        draw(now);
      };
      measure(); document.fonts?.ready.then(measure);
      const ro = new ResizeObserver(measure); ro.observe(document.body);
      const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (!reduce) { if (vis) vid.play().catch(() => {}); else vid.pause(); } }); io.observe(el);
      addEventListener("resize", measure);
      const still = () => draw(0);
      if (reduce) { addEventListener("scroll", still, { passive: true }); still(); } else raf = requestAnimationFrame(frame);
      cleanup = () => { vid.pause(); vid.removeAttribute("src"); vtex.dispose(); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener("resize", measure); removeEventListener("scroll", still); meshes.forEach((m) => m.geometry.dispose()); r.dispose(); r.domElement.remove(); };
    })().catch(() => { if (!dead) onFail(); });
    return () => { dead = true; cleanup(); };
  }, [onFail]);

  return (<>
    <div ref={host} className="ribbons gl" aria-hidden="true" />
    <img ref={img} className="zr-logo" src="/zivon-logo.png" alt="" aria-hidden="true" style={{ opacity: 0 }} />
  </>);
}
