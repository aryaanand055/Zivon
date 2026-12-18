// Still pictures of characters for lists (the digital store). One shared renderer draws them one at a time,
// so a long list never opens many WebGL contexts.
type Focus = "full" | "head" | "feet";
const cache = new Map<string, Promise<string>>();
let chain: Promise<unknown> = Promise.resolve();
let shared: Promise<{ r: any; scene: any; cam: any; THREE: any; Z: any }> | null = null;

async function boot() {
  const THREE = await import("three");
  const Z: any = await import("../../display/src/gym/blocky.js");
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(2); r.setSize(220, 260);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a2118, 1.1));
  const sun = new THREE.DirectionalLight(0xffe4bd, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 220 / 260, 0.1, 50);
  return { r, scene, cam, THREE, Z };
}

/** A picture (data URL) of the character built from `look`, framed on the whole body, the head or the feet. */
export function thumb(look: Record<string, unknown>, focus: Focus = "full"): Promise<string> {
  const key = focus + JSON.stringify(look);
  const hit = cache.get(key);
  if (hit) return hit;
  const job = chain.then(async () => {
    shared ??= boot();
    const { r, scene, cam, Z } = await shared;
    const ch = Z.buildCharacter(look, { outline: true });
    ch.rotation.y = 0.45; scene.add(ch);
    Z.ANIMS.idle(ch.userData.J, 0, ch.userData.baseY);
    if (focus === "head") { cam.position.set(0, 1.5, 3.0); cam.lookAt(0, 1.42, 0); }
    else if (focus === "feet") { cam.position.set(0, 0.3, 1.9); cam.lookAt(0, 0.22, 0); }
    else { cam.position.set(0, 1.25, 5.6); cam.lookAt(0, 0.95, 0); }
    r.render(scene, cam);
    const url = r.domElement.toDataURL("image/png");
    scene.remove(ch);
    return url;
  });
  chain = job.catch(() => undefined);
  cache.set(key, job);
  return job;
}
