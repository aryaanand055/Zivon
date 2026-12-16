"use client";
import { useEffect, useRef, useState } from "react";
import { Ribbons, FLOW, LOGO, WIDTH, TURNS, PHASE, SPEED, LW, LH, bezierSamples, ease, lerp, clamp01, type Pt } from "./ribbons";

/**
 * The same three ribbons as ribbons.tsx, but real: each is a subdivided cloth strip in three.js, lit with physically
 * based gold (metal, satin roughness) in a studio environment, so highlights, folds and shadows come from the light and
 * the surface normals, not from painted gradients. The strip is cupped across its width and rippled along it, and its
 * edges flutter, which is what makes satin catch the light unevenly. Where WebGL is unavailable the 2D version is used.
 */
let M = 170, C = 16; // rows along, columns across (fewer on phones)

export function RibbonsGL({ layer = "back" }: { layer?: "back" | "front" }) {
  const [mode, setMode] = useState<"gl" | "2d" | null>(null);
  useEffect(() => {
    try { const c = document.createElement("canvas"); setMode(c.getContext("webgl2") || c.getContext("webgl") ? "gl" : "2d"); } catch { setMode("2d"); }
    if ((navigator as any).connection?.saveData) setMode("2d");
  }, []);
  if (mode === null) return null;
  return mode === "gl" ? <Scene layer={layer} onFail={() => setMode("2d")} /> : layer === "back" ? <Ribbons /> : null;
}

function Scene({ onFail, layer }: { onFail: () => void; layer: "back" | "front" }) {
  const host = useRef<HTMLDivElement>(null), img = useRef<HTMLImageElement>(null);
  // Two canvases share the three ribbons: one sits behind the title, the other in front of it.
  const MINE = layer === "back" ? [0] : [1, 2];

  useEffect(() => {
    let dead = false, raf = 0, cleanup = () => {};
    if (innerWidth < 760) { M = 110; C = 10; }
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
      const pm = new THREE.PMREMGenerator(r); const env = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = env; (scene as any).environmentIntensity = 0.35;
      const key = new THREE.DirectionalLight(0xfff0d0, 4.6); key.position.set(-700, 260, 260); scene.add(key);
      const rim = new THREE.DirectionalLight(0xffc27a, 0.9); rim.position.set(700, -200, 300); scene.add(rim);
      const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -3000, 3000); cam.position.z = 1000;

      const gold = new THREE.MeshPhysicalMaterial({ color: 0xe0ad4a, metalness: 1, roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.35, side: THREE.DoubleSide, transparent: true });
      const white = new THREE.MeshPhysicalMaterial({ color: 0xf6efe2, metalness: 0.0, roughness: 0.42, sheen: 1, sheenColor: new THREE.Color(0xfff6e0), sheenRoughness: 0.4, side: THREE.DoubleSide, transparent: true });
      // Real satin footage (Mixkit, free licence) plays on the ribbon surface; the PBR lighting still adds shine and folds on top.
      const vid = document.createElement("video");
      vid.src = "/media/satin.mp4"; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = "auto"; vid.crossOrigin = "anonymous";
      const vtex = new THREE.VideoTexture(vid); vtex.colorSpace = THREE.SRGBColorSpace; vtex.wrapS = vtex.wrapT = THREE.MirroredRepeatWrapping;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) vid.play().catch(() => {});
      // Satin: the light streaks along the threads (anisotropic highlight running down the ribbon), soft sheen at grazing angles, no metal.
      for (const m of [gold]) { m.map = vtex; m.color.set(0xd9bd88); m.metalness = 0; m.roughness = 0.58; m.clearcoat = 0; m.sheen = 0.55; m.sheenColor = new THREE.Color(0xffd98a); m.sheenRoughness = 0.45; m.specularIntensity = 0.42; m.specularColor = new THREE.Color(0xffe2a8); m.envMapIntensity = 0.5; (m as any).anisotropy = 0.8; (m as any).anisotropyRotation = Math.PI / 2; m.needsUpdate = true; }
      // Fine woven grain, so the cloth has a surface instead of a smooth plastic sheen.
      const wv = document.createElement("canvas"); wv.width = wv.height = 128; const wx = wv.getContext("2d")!;
      for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { const v = ((x / 2 + y / 2) % 2 ? 170 : 90) + Math.random() * 50; wx.fillStyle = `rgb(${v},${v},${v})`; wx.fillRect(x, y, 2, 2); }
      const weave = new THREE.CanvasTexture(wv); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(26, 120);
      for (const m of [gold, white]) { m.bumpMap = weave; m.bumpScale = 1.1; m.vertexColors = true; m.needsUpdate = true; }
      const mats = [gold, white, gold.clone()];
      mats[2].map = vtex; white.roughness = 0.6; white.sheen = 0.6; white.specularIntensity = 0.4; white.envMapIntensity = 0.5; (white as any).anisotropy = 0.8; (white as any).anisotropyRotation = Math.PI / 2; white.needsUpdate = true;
      const meshes = [0, 1, 2].map((i) => {
        const g = new THREE.BufferGeometry(), n = (M + 1) * (C + 1);
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const uv = new Float32Array(n * 2);
        for (let a = 0; a <= M; a++) for (let b = 0; b <= C; b++) { const q = a * (C + 1) + b; uv[q * 2] = b / C; uv[q * 2 + 1] = (a / M) * 1.6 + i * 0.37; }
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        const idx: number[] = [];
        for (let a = 0; a < M; a++) for (let b = 0; b < C; b++) { const i0 = a * (C + 1) + b, i1 = i0 + 1, i2 = i0 + C + 1, i3 = i2 + 1; idx.push(i0, i2, i1, i1, i2, i3); }
        g.setIndex(idx);
        const m = new THREE.Mesh(g, mats[i]); m.frustumCulled = false; m.renderOrder = [0, 2, 1][i]; if (MINE.includes(i)) scene.add(m); return m;
      });

      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let anchors: number[] = [], w = 1, h = 1, last = 0, vis = true, twistAcc = 0, lastY = 0, scrollV = 0, sTop = 0, sLen = 0, ySm = -1;
      // Inside the services section the page scrolls a long way while the cards slide; the ribbons should barely react there, so scroll
      // distance travelled inside that section only counts for 15%.
      const calmY = (y: number) => y - 0.85 * Math.min(Math.max(0, y - sTop), sLen);
      const measure = () => {
        w = innerWidth; h = innerHeight; r.setPixelRatio(Math.min(w < 760 ? 1.25 : 1.5, devicePixelRatio || 1)); r.setSize(w, h);
        cam.left = 0; cam.right = w; cam.top = 0; cam.bottom = -h; cam.updateProjectionMatrix();
        anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-rk]")).map((a) => {
          const rr = a.getBoundingClientRect(), top = rr.top + scrollY; return a.dataset.rk === "end" ? top + rr.height - h : top - h * 0.35;
        }).map((v, i, arr) => Math.max(v, i ? arr[i - 1] + 1 : 0)); anchors[0] = 0;
        const sv = document.getElementById("services"); if (sv) { const rr = sv.getBoundingClientRect(); sTop = rr.top + scrollY - h * 0.2; sLen = Math.max(0, rr.height - h * 0.6); }
        lastY = calmY(scrollY);
        const e = anchors.length - 1; if (e > 1) anchors[e - 1] = Math.min(anchors[e] - 1, Math.max(anchors[e - 1], anchors[e] - h * 0.8));
      };

      // Each ribbon lives on its own depth layer, so one always passes cleanly in front of or behind another and they never cut through each other.
      const ZOFF = [-420, 0, 420];
      const MOT = [
        { th0: 0.1, thA: 1.0, thF: 0.17, thP: 0.4, cxA: 0.3, cxF: 0.11, cxP: 1.1, cyA: 0.3, cyF: 0.09, cyP: 2.3, sA: 0.12, scr: 0.8 },
        { th0: 2.44, thA: 0.85, thF: 0.13, thP: 2.1, cxA: 0.28, cxF: 0.1, cxP: 3.0, cyA: 0.3, cyF: 0.14, cyP: 0.7, sA: 0.1, scr: -0.9 },
        { th0: 0.0, thA: 1.2, thF: 0.15, thP: 4.0, cxA: 0.3, cxF: 0.12, cxP: 5.2, cyA: 0.28, cyF: 0.08, cyP: 4.1, sA: 0.14, scr: 0.6 },
      ];
      const T = new THREE.Vector3(), Wv = new THREE.Vector3(), Nv = new THREE.Vector3();
      // Physics: each ribbon's centre line is a chain of points pulled toward its path by springs. The middle is held firmly and the ends
      // loosely, so a fast scroll swings the ribbon, the tails trail behind and overshoot, and the twist carries momentum before it settles.
      const SIM = [0, 1, 2].map(() => ({ x: new Float32Array((M + 1) * 2), v: new Float32Array((M + 1) * 2), ph: new Float32Array(M + 1), pv: new Float32Array(M + 1), init: false }));
      const KS = Array.from({ length: M + 1 }, (_, i) => 0.035 + 0.11 * Math.pow(Math.sin(Math.PI * (i / M)), 0.8));
      const draw = (time: number, dt = 22, snap = false) => {
        const nA = anchors.length - 1; if (nA < 1) return;
        const y = scrollY; let k = 0; while (k < nA - 1 && y >= anchors[k + 1]) k++;
        const t = ease(clamp01((y - anchors[k]) / Math.max(1, anchors[k + 1] - anchors[k])));
        const logoT = k === nA - 1 ? t : 0, L = ease(clamp01(logoT / 0.78)), F = ease(clamp01((logoT - 0.74) / 0.26));
        const kw = Math.min(w * 0.56, h * 0.5 * LW / LH, 560) / LW, lx = w / 2 - (LW / 2) * kw, ly = h * 0.55 - (LH / 2) * kw, wob = reduce ? 0 : 1, tm = time * 0.001;
        [0, 1, 2].forEach((ri) => {
          if (!MINE.includes(ri)) return;
          // Each ribbon drifts, turns and ripples on its own slow loop (plus a nudge from scroll), independent of the others; the line is always
          // longer than the screen so it enters and leaves beyond the edges. Everything is a sum of slow sines, so the curves stay smooth.
          const m = MOT[ri], yS = snap || ySm < 0 ? calmY(y) : ySm, D = Math.hypot(w, h), th = m.th0 + m.thA * Math.sin(tm * m.thF + m.thP + yS * 0.0007 * m.scr), dx = Math.cos(th), dy = Math.sin(th);
          const cx = w * (0.5 + m.cxA * Math.sin(tm * m.cxF + m.cxP + yS * 0.0005 * m.scr)), cy = h * (0.5 + m.cyA * Math.sin(tm * m.cyF + m.cyP - yS * 0.0006 * m.scr)), amp = m.sA * Math.min(w, h);
          const late = ri === 2 ? 1 - ease(clamp01((y - (anchors[1] ?? 0) * 0.55) / (h * 1.1))) : 0;
          const tgp = LOGO[ri].map((q): Pt => [lx + q[0] * kw, ly + q[1] * kw]), SL = bezierSamples(tgp, M);
          const S: Pt[] = [], st = SIM[ri], f = Math.min(2.5, dt / 22), hard = snap || !st.init;
          for (let i = 0; i <= M; i++) {
            const sv = lerp(-1, 1, i / M), off = amp * (Math.sin(sv * 2.3 + m.thP + tm * 0.32) + 0.45 * Math.sin(sv * 4.7 + m.cxP - tm * 0.24));
            // a little weight: long spans sag slightly under their own mass
            const sh = (sv + late * 2.1) * D * 0.8, fx = cx + dx * sh - dy * off, fy = cy + dy * sh + dx * off + h * 0.025 * Math.sin(Math.PI * i / M);
            const X = st.x, V = st.v, a = i * 2;
            if (hard) { X[a] = fx; X[a + 1] = fy; V[a] = V[a + 1] = 0; }
            else { const k = KS[i] * f; V[a] = V[a] * Math.pow(0.86, f) + (fx - X[a]) * k; V[a + 1] = V[a + 1] * Math.pow(0.86, f) + (fy - X[a + 1]) * k; X[a] += V[a] * f; X[a + 1] += V[a + 1] * f; }
          }
          if (!hard) for (let i = 1; i < M; i++) { const a = i * 2, X = st.x; X[a] += 0.22 * (X[a - 2] + X[a + 2] - 2 * X[a]); X[a + 1] += 0.22 * (X[a - 1] + X[a + 3] - 2 * X[a + 1]); }
          for (let i = 0; i <= M; i++) S.push([lerp(st.x[i * 2], SL[i][0], L), lerp(st.x[i * 2 + 1], SL[i][1], L)]);
          const wf = WIDTH[ri].flow * (ri === 1 ? 2.4 : 1.5) * Math.min(1, w / 900 + 0.35);
          const pos = (meshes[ri].geometry.getAttribute("position") as any), col = (meshes[ri].geometry.getAttribute("color") as any);
          for (let i = 0; i <= M; i++) {
            const u = i / M, p = S[i], q = S[Math.min(M, i + 1)], o = S[Math.max(0, i - 1)];
            T.set(q[0] - o[0], -(q[1] - o[1]), 0).normalize();
            const phT = 1.1 * Math.sin(PHASE[ri] + u * TURNS[ri] * 0.6 * Math.PI * 2 + twistAcc * SPEED[ri] * wob);
            if (hard) { st.ph[i] = phT; st.pv[i] = 0; } else { st.pv[i] = st.pv[i] * Math.pow(0.84, f) + (phT - st.ph[i]) * 0.07 * f; st.ph[i] += st.pv[i] * f; }
            const phi = st.ph[i];
            const cs = Math.cos(phi) * (1 - L) + L, sn = Math.sin(phi) * (1 - L);
            Wv.set(-T.y * cs, T.x * cs, sn).normalize();            // width direction, twisted about the tangent
            Nv.crossVectors(T, Wv).normalize();                        // surface normal
            const prof = Math.pow(Math.sin(Math.PI * clamp01(u)), 0.45);
            const wid = lerp(wf * prof, WIDTH[ri].logo(u) * kw * 1.0, L);
            const rip = (1 - L) * wid * 0.07 * Math.sin(u * 15 + tm * 1.6 + ri);
            for (let j = 0; j <= C; j++) {
              const c = j / C - 0.5, cup = c * c * wid * 0.55 * (1 - L * 0.7);
              const pl = (1 - L) * wid * (0.1 * Math.sin(c * 9 + u * 11 + PHASE[ri] + tm * 0.5) + 0.025 * Math.sin(c * 15 - u * 9 + tm * 0.6)) * (1 - Math.abs(Math.sin(phi)) * 0.5);
              const o2 = rip + cup + pl;
              const sh = Math.min(1, Math.max(0.5, 0.8 + 3.2 * (rip + pl) / Math.max(1, wid)) * (1 - 0.22 * Math.pow(Math.abs(c) * 2, 3) * (1 - L)) * (1 - 0.1 * Math.abs(Math.sin(phi)) * (1 - L)));
              col.setXYZ(i * (C + 1) + j, sh, sh * 0.97, sh * 0.93);
              pos.setXYZ(i * (C + 1) + j, p[0] + Wv.x * wid * c + Nv.x * o2, -p[1] + Wv.y * wid * c + Nv.y * o2, Wv.z * wid * c + Nv.z * o2 + ZOFF[ri] * (1 - L));
            }
          }
          st.init = true;
          pos.needsUpdate = true; col.needsUpdate = true; meshes[ri].geometry.computeVertexNormals();
          mats[ri].opacity = 1 - F;
        });
        r.render(scene, cam);
        if (img.current) { const s = img.current.style; s.opacity = String(F); s.left = lx + "px"; s.top = ly + "px"; s.width = LW * kw + "px"; s.height = LH * kw + "px"; }
      };
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!vis || document.hidden) { last = now; return; }
        // Draw on every display frame. An earlier cap at ~45 fps skipped every other frame on 60 Hz screens, so the ribbons fell out
        // of step with the page while scrolling, which read as lag and jitter.
        const dt = Math.min(50, now - last || 16.7); last = now;
        const cy0 = calmY(scrollY), dy = cy0 - lastY; lastY = cy0;
        // Wheels scroll in steps; the ribbons follow a smoothed copy of the scroll so each notch becomes a glide instead of a jolt.
        ySm = ySm < 0 ? cy0 : ySm + (cy0 - ySm) * (1 - Math.pow(0.86, dt / 16.7)); scrollV = scrollV * 0.9 + dy * 0.1; twistAcc += dt * 0.001 + scrollV * 0.012;
        draw(now, dt);
      };
      measure(); document.fonts?.ready.then(measure);
      const ro = new ResizeObserver(measure); ro.observe(document.body);
      const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (!reduce) { if (vis) vid.play().catch(() => {}); else vid.pause(); } }); io.observe(el);
      // Phones resize the viewport whenever the address bar slides in or out; re-measuring then would make the ribbons jump, so only a real change (width, or a big height change) counts.
      let lw = innerWidth, lh = innerHeight;
      const onResize = () => { if (innerWidth !== lw || Math.abs(innerHeight - lh) > 160) { lw = innerWidth; lh = innerHeight; measure(); } };
      addEventListener("resize", onResize);
      const still = () => draw(0, 22, true);
      if (reduce) { addEventListener("scroll", still, { passive: true }); still(); } else raf = requestAnimationFrame(frame);
      cleanup = () => { vid.pause(); vid.removeAttribute("src"); vtex.dispose(); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener("resize", onResize); removeEventListener("scroll", still); meshes.forEach((m) => m.geometry.dispose()); r.dispose(); r.domElement.remove(); };
    })().catch(() => { if (!dead) onFail(); });
    return () => { dead = true; cleanup(); };
  }, [onFail]);

  return (<>
    <div ref={host} className={"ribbons gl " + layer} aria-hidden="true" />
    {layer === "back" && <img ref={img} className="zr-logo" src="/zivon-logo.png" alt="" aria-hidden="true" style={{ opacity: 0 }} />}
  </>);
}
