// Range studio: its own small renderer (interactive, boxed), with the page's shared look
// (catalogue/look.ts) and a shadow floor. Also exports the shader warm-up helpers the stage uses.
import {
  BackSide, BoxGeometry, DirectionalLight, DoubleSide, FrontSide, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, NoToneMapping, OrthographicCamera, PerspectiveCamera,
  PMREMGenerator, PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer, WebGLRenderTarget, type Camera, type Material,
  type MeshStandardMaterial,
} from "three";
import { applyRenderer, contactTexture, createRig, environment } from "./look";
import { setMaterialQuality } from "./geometry";
import { getQuality } from "../stage/quality";

export interface Studio {
  renderer: WebGLRenderer;
  scene: Scene;
  sun: DirectionalLight;
  floor: Mesh<PlaneGeometry, ShadowMaterial>;
  contact: Mesh<PlaneGeometry, MeshBasicMaterial>;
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
export async function warmPmrem(renderer: WebGLRenderer, pmrem: PMREMGenerator, room: Scene) {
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
export async function compileWithShadows(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const casters = new Scene(), seen = new Set<string>();
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.castShadow || Array.isArray(mesh.material)) return;
    const m = mesh.material as MeshStandardMaterial;
    const side = m.shadowSide ?? SHADOW_SIDE[m.side];
    // The program the shadow pass will really use: the mesh's own depth material if it has one,
    // and the instanced variant for instanced meshes.
    const inst = (mesh as InstancedMesh).isInstancedMesh, custom = mesh.customDepthMaterial;
    const key = `${mesh.geometry.uuid}:${!!m.map}:${side}:${m.alphaTest > 0}:${inst}:${custom?.uuid ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    const mat = custom ?? new MeshDepthMaterial({ map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest, side });
    casters.add(inst ? new InstancedMesh(mesh.geometry, mat, 1) : new Mesh(mesh.geometry, mat));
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
  const q = await getQuality();
  setMaterialQuality(q);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  applyRenderer(renderer, q); // the page's one look: AgX, transparent, soft key shadows
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr, q.maxDpr));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const env = await environment(renderer, (pmrem, room) => warmPmrem(renderer, pmrem, room));
  const rig = createRig(scene, env, q, shadowSpan);
  rig.aim(0, 0, 0, shadowSpan);
  const sun = rig.key;

  const floor = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // Soft contact shadow under whatever stands at the origin: grounds it on every tier,
  // and is the only shadow on the low tier.
  const contact = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, opacity: q.shadows === "baked" ? 0.55 : 0.32, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.01;
  contact.scale.setScalar(shadowSpan * 0.55);
  contact.renderOrder = -1;
  scene.add(contact);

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
    renderer, scene, sun, floor, contact,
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
