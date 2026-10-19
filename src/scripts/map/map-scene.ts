// "Find us": Nigeria and its neighbours as a raised 3D map (Natural Earth borders) with a
// gold pin at the yard. The camera flies in from above on arrival; flyTo('pin') zooms in on
// the pin's coordinates, flyTo('overview') pulls back out. Navy edges fade into the page.
import {
  CanvasTexture, Color, ConeGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, LineBasicMaterial,
  LineSegments, BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping,
  PerspectiveCamera, RepeatWrapping, RingGeometry, Scene, Shape, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
  WebGLRenderer, AdditiveBlending, CylinderGeometry, Path,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import shapes from "../../content/map-shapes.json";
import { project } from "./project";

type Ring = number[][];
export type View = "overview" | "pin";
export interface MapScene {
  /** Screen positions (CSS px in the host) of named anchors, for the HTML labels and pin button. */
  anchors: () => Record<string, { x: number; y: number; visible: boolean }>;
  flyTo: (view: View) => void;
  onFrame: (fn: () => void) => void;
  dispose: () => void;
}

const NIGERIA_H = 0.34, OTHER_H = 0.1;
const GOLD = new Color("#f4cd75");
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function shapeOf(rings: Ring[]) {
  const toV = (r: Ring) => r.map(([lon, lat]) => new Vector2(...project(lon, lat)));
  const shape = new Shape(toV(rings[0]));
  for (const hole of rings.slice(1)) shape.holes.push(new Path(toV(hole)));
  return shape;
}

function extrude(polygons: Ring[][], depth: number) {
  const geos = polygons.map((p) => {
    const g = new ExtrudeGeometry(shapeOf(p), { depth, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); // shape y (north) → -z, extrusion → up
    return g;
  });
  const merged = mergeGeometries(geos)!;
  geos.forEach((g) => g.dispose());
  return merged;
}

// Fine dot grid for Nigeria's surface (top-face UVs are in map units, one dot per 0.125°).
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  g.fillStyle = "#bcc4d0";
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(16, 16, 2.6, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(8, 8);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export async function createMapScene(host: HTMLElement, pin: { lon: number; lat: number }, places: Record<string, { lon: number; lat: number }>): Promise<MapScene> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.05, 400);

  scene.add(new HemisphereLight(0xc9d8ff, 0x03173a, 1.6));
  const sun = new DirectionalLight(0xffffff, 1.7);
  sun.position.set(-6, 14, 9);
  scene.add(sun);

  // Countries: neighbours low and quiet, Nigeria raised with a gold edge.
  const nigeria = shapes.countries.find((c) => c.name === "Nigeria")!;
  const others = shapes.countries.filter((c) => c !== nigeria);
  const otherMat = new MeshStandardMaterial({ color: 0x0c2a56, roughness: 0.9, metalness: 0 });
  const otherMesh = new Mesh(extrude(others.flatMap((c) => c.polygons as Ring[][]), OTHER_H), otherMat);
  scene.add(otherMesh);
  const dots = dotTexture();
  const ngMat = new MeshStandardMaterial({ color: 0x1d4f8f, map: dots, roughness: 0.75, metalness: 0.05 });
  const ngMesh = new Mesh(extrude(nigeria.polygons as Ring[][], NIGERIA_H), ngMat);
  scene.add(ngMesh);

  // Neighbour borders: thin, faint segments just above their tops.
  const seg: number[] = [];
  for (const c of others) for (const p of c.polygons as Ring[][]) {
    const r = p[0];
    for (let i = 1; i < r.length; i++) {
      const [ax, ay] = project(r[i - 1][0], r[i - 1][1]), [bx, by] = project(r[i][0], r[i][1]);
      seg.push(ax, OTHER_H + 0.004, -ay, bx, OTHER_H + 0.004, -by);
    }
  }
  const segGeo = new BufferGeometry();
  segGeo.setAttribute("position", new Float32BufferAttribute(seg, 3));
  const segMat = new LineBasicMaterial({ color: 0x8fa7c8, transparent: true, opacity: 0.32 });
  scene.add(new LineSegments(segGeo, segMat));

  // Nigeria's border: a gold line with real width.
  const borderMat = new LineMaterial({ color: GOLD.getHex(), linewidth: 1.6, transparent: true, opacity: 0.95, worldUnits: false });
  const borders: Line2[] = [];
  for (const p of nigeria.polygons as Ring[][]) {
    const pts = p[0].flatMap(([lon, lat]) => { const [x, y] = project(lon, lat); return [x, NIGERIA_H + 0.006, -y]; });
    const g = new LineGeometry();
    g.setPositions(pts);
    const line = new Line2(g, borderMat);
    line.computeLineDistances();
    borders.push(line);
    scene.add(line);
  }

  // A faint 1° graticule on the sea, and a gold crosshair on the pin's latitude and longitude
  // that fades in as the camera closes in.
  const grid: number[] = [];
  for (let lon = -6; lon <= 22; lon++) { const [x0, y0] = project(lon, -4), [x1, y1] = project(lon, 20); grid.push(x0, 0, -y0, x1, 0, -y1); }
  for (let lat = -4; lat <= 20; lat++) { const [x0, y0] = project(-6, lat), [x1, y1] = project(22, lat); grid.push(x0, 0, -y0, x1, 0, -y1); }
  const gridGeo = new BufferGeometry();
  gridGeo.setAttribute("position", new Float32BufferAttribute(grid, 3));
  const gridMat = new LineBasicMaterial({ color: 0x8fa7c8, transparent: true, opacity: 0.08, depthWrite: false });
  scene.add(new LineSegments(gridGeo, gridMat));
  const [qx, qy] = project(pin.lon, pin.lat), cross: number[] = [], REACH = 2.4, Y = NIGERIA_H + 0.01;
  cross.push(qx - REACH, Y, -qy, qx + REACH, Y, -qy, qx, Y, -qy - REACH, qx, Y, -qy + REACH);
  const crossGeo = new BufferGeometry();
  crossGeo.setAttribute("position", new Float32BufferAttribute(cross, 3));
  const crossMat = new LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new LineSegments(crossGeo, crossMat));

  // The pin: gold head on a tapered point, a soft beam and pulsing rings on the ground.
  const [px, py] = project(pin.lon, pin.lat);
  const ground = new Vector3(px, NIGERIA_H + 0.002, -py);
  const pinGroup = new Group();
  pinGroup.position.copy(ground);
  const gold = new MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.4 });
  const head = new Mesh(new SphereGeometry(0.2, 32, 16), gold);
  head.position.y = 1.05;
  const point = new Mesh(new ConeGeometry(0.115, 0.86, 32, 1, true), gold);
  point.rotation.x = Math.PI;
  point.position.y = 0.52;
  const beam = new Mesh(new CylinderGeometry(0.02, 0.02, 1, 12, 1, true), new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }));
  beam.position.y = 0.5;
  const dot = new Mesh(new RingGeometry(0, 0.07, 32), new MeshBasicMaterial({ color: GOLD }));
  dot.rotation.x = -Math.PI / 2;
  dot.position.y = 0.003;
  const pulses = [0, 1, 2].map(() => {
    const m = new Mesh(new RingGeometry(0.86, 1, 64), new MeshBasicMaterial({ color: GOLD, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.004;
    pinGroup.add(m);
    return m;
  });
  pinGroup.add(head, point, beam, dot);
  scene.add(pinGroup);

  // Camera rig: look-at target, distance, polar tilt from vertical, azimuth. Flights blend
  // between two rigs; distance blends in log space so the zoom feels even.
  type Rig = { tx: number; tz: number; dist: number; polar: number; az: number };
  const [cx, cy] = project(8.6, 9.0); // Nigeria's middle
  let overview: Rig = { tx: cx, tz: -cy, dist: 40, polar: 0.7, az: -0.12 };
  const pinRig: Rig = { tx: px, tz: -py, dist: 7, polar: 0.95, az: 0.4 };
  const intro: Rig = { tx: cx, tz: -cy - 1.5, dist: 95, polar: 0.12, az: -0.5 };
  let from: Rig = intro, to: Rig = overview, flight = 0, flightLen = 3.2, view: View = "overview";
  let current: Rig = { ...intro };
  let w = 1, h = 1, time = 0, side = true;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  function blend(a: Rig, b: Rig, t: number): Rig {
    return {
      tx: lerp(a.tx, b.tx, t), tz: lerp(a.tz, b.tz, t),
      dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)),
      polar: lerp(a.polar, b.polar, t), az: lerp(a.az, b.az, t),
    };
  }

  function placeCamera(r: Rig) {
    const az = r.az + Math.sin(time * 0.12) * 0.035 + pointer.sx * 0.05;
    const polar = r.polar + pointer.sy * 0.03;
    const s = Math.sin(polar) * r.dist;
    camera.position.set(r.tx + Math.sin(az) * s, Math.cos(polar) * r.dist, r.tz + Math.cos(az) * s);
    camera.lookAt(r.tx, NIGERIA_H, r.tz);
    // The pin keeps about the same size on screen at every zoom.
    pinGroup.scale.setScalar(Math.min(1.6, Math.max(0.08, r.dist / 26)));
  }

  function resize() {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    side = w > 900; // copy sits left of the map on wide screens (matches the CSS)
    // Fit Nigeria (≈ 13 × 10 units) in the share of the frame it has.
    const span = 15.5 / (side ? 0.56 : 1);
    const fitW = span / 2 / (Math.tan((15 * Math.PI) / 180) * camera.aspect);
    const fitH = 12 / 2 / Math.tan((15 * Math.PI) / 180);
    overview = { ...overview, dist: Math.max(fitW, fitH) * 1.02 };
    if (view === "overview" && flight >= 1) current = { ...overview };
    if (to !== pinRig) to = overview;
    if (side) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.setViewOffset(w, h, 0, -h * 0.04, w, h);
    camera.updateProjectionMatrix();
    borderMat.resolution.set(w, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const b = host.getBoundingClientRect();
    pointer.x = ((e.clientX - b.left) / b.width) * 2 - 1;
    pointer.y = ((e.clientY - b.top) / b.height) * 2 - 1;
  };
  host.parentElement!.addEventListener("pointermove", onPointer);

  const frameFns: (() => void)[] = [];
  function frame(dt: number) {
    time += dt;
    if (flight < 1) {
      flight = Math.min(1, flight + dt / flightLen);
      current = blend(from, to, ease(flight));
    } else current = to === pinRig ? pinRig : overview;
    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 2.5);
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 2.5);
    placeCamera(current);
    const near = Math.log(overview.dist / current.dist) / Math.log(overview.dist / pinRig.dist);
    crossMat.opacity = Math.min(1, Math.max(0, near)) * 0.6;
    pulses.forEach((m, i) => {
      const t = (time * 0.42 + i / pulses.length) % 1;
      m.scale.setScalar(0.08 + t * 0.9);
      (m.material as MeshBasicMaterial).opacity = (1 - t) * 0.75;
    });
    head.position.y = 1.05 + Math.sin(time * 2) * 0.04;
    renderer.render(scene, camera);
    frameFns.forEach((fn) => fn());
  }

  // Runs only while the map is on screen and the tab is visible.
  let onScreen = false, raf = 0, last = 0;
  const tick = (now: number) => {
    frame(Math.min(0.05, (now - last) / 1000 || 0));
    last = now;
    raf = requestAnimationFrame(tick);
  };
  let started = false;
  const sync = () => {
    const run = onScreen && !document.hidden;
    if (run && !started) { started = true; flight = 0; } // the fly-in starts when the reader arrives
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { threshold: 0.2 });
  io.observe(host);
  document.addEventListener("visibilitychange", sync);

  placeCamera(current);
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  host.dataset.state = "ready";

  const v = new Vector3();
  const anchorPoints: Record<string, Vector3> = {
    pin: new Vector3(),
    ...Object.fromEntries(Object.entries(places).map(([k, p]) => { const [x, y] = project(p.lon, p.lat); return [k, new Vector3(x, NIGERIA_H, -y)]; })),
  };

  return {
    anchors() {
      anchorPoints.pin.copy(head.position).multiply(pinGroup.scale).add(pinGroup.position);
      const out: Record<string, { x: number; y: number; visible: boolean }> = {};
      for (const [k, p] of Object.entries(anchorPoints)) {
        v.copy(p).project(camera);
        out[k] = { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
      }
      return out;
    },
    flyTo(next) {
      if (next === view && flight >= 1) return;
      view = next;
      from = { ...current };
      to = next === "pin" ? pinRig : overview;
      flightLen = next === "pin" ? 2.4 : 1.9;
      flight = 0;
    },
    onFrame(fn) { frameFns.push(fn); },
    dispose() {
      io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      host.parentElement?.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
      scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
      [otherMat, ngMat, segMat, gridMat, crossMat, borderMat, gold, dots].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
