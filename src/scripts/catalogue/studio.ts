// Shared studio: renderer, lighting and shadow floor for catalogue products.
import {
  BackSide, BoxGeometry, DirectionalLight, DoubleSide, FrontSide, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, NeutralToneMapping, NoToneMapping, OrthographicCamera, PCFShadowMap, PerspectiveCamera,
  PMREMGenerator, PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer, WebGLRenderTarget, type Camera, type Material,
  type MeshStandardMaterial,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export interface Studio {
  renderer: WebGLRenderer;
  scene: Scene;
  sun: DirectionalLight;
  floor: Mesh<PlaneGeometry, ShadowMaterial>;
  size: () => { w: number; h: number };
  render: (camera: Camera) => void;
  /** compileAsync for the scene plus its shadow pass, so the first visible frame links nothing. */
  compile: (camera: Camera) => Promise<void>;
  onResize: (fn: (w: number, h: number) => void) => void;
  dispose: () => void;
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// PMREMGenerator.fromScene links its shaders synchronously; the GGX prefilter alone blocked
// the main thread for ~0.7–1 s on Windows/ANGLE with a cold shader cache. Link the same
// programs first with compileAsync (KHR_parallel_shader_compile) so fromScene finds them
// ready. Same programs, same output: this only changes when the work happens. Uses
// PMREMGenerator internals of the pinned three 0.186.1; if they change it skips the warm-up.
async function warmPmrem(renderer: WebGLRenderer, pmrem: PMREMGenerator, room: Scene) {
  const p = pmrem as unknown as { _setSize?: (n: number) => void; _allocateTargets?: () => WebGLRenderTarget; _blurMaterial?: Material; _ggxMaterial?: Material; _pingPongRenderTarget?: WebGLRenderTarget; _lodMeshes?: Mesh[] };
  if (!p._setSize || !p._allocateTargets) return () => {};
  p._setSize(256); // fromScene's default size; allocating now creates the blur/GGX materials it reuses
  p._allocateTargets().dispose();
  const plane = p._lodMeshes?.[0]?.geometry; // the geometry fromScene draws them with (its attributes are part of the key)
  if (!p._blurMaterial || !p._ggxMaterial || !p._pingPongRenderTarget || !plane) return () => {};
  const flat = new OrthographicCamera(), cube = new PerspectiveCamera(90, 1, 0.1, 100);
  // Stand-in for fromScene's background box; kept alive until fromScene has run, since
  // disposing it would release the shared program.
  const background = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ side: BackSide, depthWrite: false, depthTest: false }));
  // Match fromScene's render state (offscreen half-float target, no tone mapping) so the
  // program cache keys are identical.
  const target = renderer.getRenderTarget(), toneMapping = renderer.toneMapping;
  renderer.setRenderTarget(p._pingPongRenderTarget);
  renderer.toneMapping = NoToneMapping;
  const ready = [
    renderer.compileAsync(room, cube), renderer.compileAsync(background, cube),
    renderer.compileAsync(new Mesh(plane, p._blurMaterial), flat), renderer.compileAsync(new Mesh(plane, p._ggxMaterial), flat),
  ];
  renderer.setRenderTarget(target);
  renderer.toneMapping = toneMapping;
  await Promise.all(ready);
  return () => { background.geometry.dispose(); background.material.dispose(); };
}

// compileAsync skips the shadow pass, which draws every caster with three's internal depth
// material; the studio's first visible frame then linked that program synchronously (~200 ms).
// Link identical stand-ins in parallel too. They are never disposed: disposing would release
// the shared program before the shadow pass picks it up.
const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };
async function compileWithShadows(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const casters = new Scene(), seen = new Set<string>();
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.castShadow || Array.isArray(mesh.material)) return;
    const m = mesh.material as MeshStandardMaterial;
    const side = m.shadowSide ?? SHADOW_SIDE[m.side];
    const key = `${mesh.geometry.uuid}:${!!m.map}:${side}:${m.alphaTest > 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    casters.add(new Mesh(mesh.geometry, new MeshDepthMaterial({ map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest, side })));
  });
  const ready = [renderer.compileAsync(scene, camera)];
  if (renderer.shadowMap.enabled && casters.children.length) {
    // The shadow pass renders offscreen (linear output, no tone mapping) with the scene's lights.
    const target = renderer.getRenderTarget(), tmp = new WebGLRenderTarget(1, 1);
    renderer.setRenderTarget(tmp);
    ready.push(renderer.compileAsync(casters, camera, scene));
    renderer.setRenderTarget(target);
    tmp.dispose();
  }
  await Promise.all(ready);
  // A program's first use reads back its link logs and uniforms. Do that now, while the GPU
  // queue is empty, rather than mid-frame behind queued draws (where it waited ~170 ms).
  const programs = new Set<{ getUniforms: () => unknown }>();
  for (const root of [scene, casters]) root.traverse((o) => {
    const m = (o as Mesh).material;
    if (!m || Array.isArray(m)) return;
    const program = (renderer.properties.get(m) as { currentProgram?: { getUniforms: () => unknown } }).currentProgram;
    if (program) programs.add(program);
  });
  for (const program of programs) program.getUniforms();
}

export async function createStudio(host: HTMLElement, { shadowSpan = 15, maxDpr = 1.75 } = {}): Promise<Studio> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  // Approved product look: soft room reflections plus a hemisphere fill. Keep these values.
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  await nextFrame();
  const warmed = await warmPmrem(renderer, pmrem, room);
  const env = pmrem.fromScene(room, 0.04).texture;
  warmed();
  scene.environment = env;
  scene.environmentIntensity = 0.3;
  pmrem.dispose();

  scene.add(new HemisphereLight(0xf4f6ff, 0x6d6150, 1.05));
  const sun = new DirectionalLight(0xfff6ea, 2.1);
  sun.position.set(8, 18, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan, near: 1, far: 60 });
  scene.add(sun);
  const rim = new DirectionalLight(0xffc56b, 1.3); // warm gold rim from behind, Norstar accent
  rim.position.set(-12, 7, -14);
  scene.add(rim);

  const floor = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let w = 1, h = 1;
  const listeners: ((w: number, h: number) => void)[] = [];
  const resize = () => {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    listeners.forEach((fn) => fn(w, h));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  return {
    renderer, scene, sun, floor,
    size: () => ({ w, h }),
    render: (camera) => renderer.render(scene, camera),
    compile: (camera) => compileWithShadows(renderer, scene, camera),
    onResize: (fn) => { listeners.push(fn); fn(w, h); },
    dispose: () => {
      ro.disconnect();
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** Runs `frame` only while the host is on screen and the tab is visible. */
export function visibleLoop(host: HTMLElement, frame: (dt: number, t: number) => void) {
  let onScreen = false, raf = 0, last = 0, t = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    t += dt;
    frame(dt, t);
    raf = requestAnimationFrame(tick);
  };
  const sync = () => {
    const run = onScreen && !document.hidden;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { rootMargin: "100px" });
  io.observe(host);
  document.addEventListener("visibilitychange", sync);
  return () => { io.disconnect(); document.removeEventListener("visibilitychange", sync); cancelAnimationFrame(raf); raf = 0; };
}
