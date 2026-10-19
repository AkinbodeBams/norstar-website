// Shared studio: renderer, lighting and shadow floor for catalogue products.
import {
  DirectionalLight, HemisphereLight, Mesh, NeutralToneMapping, PCFShadowMap, PMREMGenerator,
  PlaneGeometry, Scene, ShadowMaterial, WebGLRenderer, type Camera,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export interface Studio {
  renderer: WebGLRenderer;
  scene: Scene;
  sun: DirectionalLight;
  floor: Mesh<PlaneGeometry, ShadowMaterial>;
  size: () => { w: number; h: number };
  render: (camera: Camera) => void;
  onResize: (fn: (w: number, h: number) => void) => void;
  dispose: () => void;
}

export function createStudio(host: HTMLElement, { shadowSpan = 15, maxDpr = 1.75 } = {}): Studio {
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
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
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
