// "Find us": Nigeria and its neighbours as a raised 3D map (Natural Earth borders), and a scroll
// zoom from West Africa down to the street outside the yard. setProgress(0–1) moves the camera
// through six framings: West Africa → Nigeria → Lagos State → Lekki/Ajah → the street → the pin.
// Distances blend in log space, so the zoom feels even. Layers fade in as their scale arrives:
// the Lagos State outline, main roads, then local streets, the lagoon and the sea along the real
// coast (OpenStreetMap, © OpenStreetMap contributors, ODbL; scripts/prepare-osm.mjs). Road and
// place labels are HTML (find-us.ts) placed from labelCandidates(). Navy edges fade into the page.
import {
  CanvasTexture, Color, ConeGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, LineBasicMaterial,
  LineSegments, BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping,
  PerspectiveCamera, RepeatWrapping, RingGeometry, Scene, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
  WebGLRenderer, AdditiveBlending, CylinderGeometry, Path,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import shapes from "../../content/map-shapes.json";
import osm from "../../content/map-osm.json";
import { project } from "./project";

type Ring = number[][];
export interface ScreenPoint { x: number; y: number; visible: boolean }
export interface RoadLabel { name: string; cls: number; x: number; y: number; angle: number; length: number }
export interface PlaceLabel { name: string; kind: "city" | "place" | "local"; x: number; y: number; weight: number }
export interface MapScene {
  /** Screen positions (CSS px in the host) of named anchors (the pin, places). */
  anchors: () => Record<string, ScreenPoint>;
  /** Scroll progress 0–1: West Africa → … → the pin. */
  setProgress: (p: number) => void;
  /** Labels that may show at the current zoom, in screen space (find-us.ts places and culls them). */
  labelCandidates: () => { roads: RoadLabel[]; places: PlaceLabel[] };
  onFrame: (fn: () => void) => void;
  dispose: () => void;
}

const NIGERIA_H = 0.34, OTHER_H = 0.1;
const GOLD = new Color("#f4cd75");
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const span = (p: number, a: number, b: number) => smooth((p - a) / (b - a));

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

/** Flat polygons (water, sea) at height y. */
function flat(polys: Ring[], y: number) {
  const geos = polys.map((r) => { const g = new ShapeGeometry(shapeOf([r])); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; });
  return geos.length ? mergeGeometries(geos)! : new BufferGeometry();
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

// ---------- Zoom framings: centre (lon, lat), visible span in map units (w × h), tilt, turn ----------
type Key = { p: number; lon: number; lat: number; w: number; h: number; polar: number; az: number };
const PIN0 = osm.pin;
const KEYS: Key[] = [
  { p: 0, lon: 4, lat: 11, w: 34, h: 22, polar: 0.35, az: -0.2 },           // West Africa
  { p: 0.2, lon: 8.6, lat: 9.0, w: 15.5, h: 12, polar: 0.62, az: -0.12 },  // Nigeria
  { p: 0.42, lon: 3.62, lat: 6.56, w: 1.9, h: 0.75, polar: 0.5, az: -0.04 }, // Lagos State
  { p: 0.62, lon: 3.57, lat: 6.455, w: 0.2, h: 0.1, polar: 0.42, az: 0.12 },  // Lekki and Ajah
  { p: 0.82, lon: PIN0.lon, lat: PIN0.lat, w: 0.024, h: 0.016, polar: 0.48, az: 0.28 }, // the street
  { p: 1, lon: PIN0.lon, lat: PIN0.lat, w: 0.008, h: 0.007, polar: 0.8, az: 0.42 },     // the pin
];
export const ZOOM_KEYS = KEYS.map((k) => k.p);

export async function createMapScene(host: HTMLElement, pin: { lon: number; lat: number }, places: Record<string, { lon: number; lat: number }>): Promise<MapScene> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance", logarithmicDepthBuffer: false });
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.05, 400);

  scene.add(new HemisphereLight(0xc9d8ff, 0x03173a, 1.6));
  const sun = new DirectionalLight(0xffffff, 1.7);
  sun.position.set(-6, 14, 9);
  scene.add(sun);

  // Countries: neighbours low and quiet, Nigeria raised with a gold edge. Nigeria's dots fade out
  // as the camera closes in (at street scale one dot would be a kilometre across).
  const nigeria = shapes.countries.find((c) => c.name === "Nigeria")!;
  const others = shapes.countries.filter((c) => c !== nigeria);
  const otherMat = new MeshStandardMaterial({ color: 0x0c2a56, roughness: 0.9, metalness: 0 });
  const otherMesh = new Mesh(extrude(others.flatMap((c) => c.polygons as Ring[][]), OTHER_H), otherMat);
  scene.add(otherMesh);
  const dots = dotTexture();
  const uDots = { value: 1 };
  const ngMat = new MeshStandardMaterial({ color: 0x1d4f8f, map: dots, roughness: 0.75, metalness: 0.05 });
  // The map texel is mixed toward the texture's average colour as uDots goes to 0.
  ngMat.onBeforeCompile = (s) => {
    s.uniforms.uDots = uDots;
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "uniform float uDots;\nvoid main() {")
      .replace("#include <map_fragment>", `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  sampledDiffuseColor.rgb = mix( vec3( 0.52, 0.57, 0.65 ), sampledDiffuseColor.rgb, uDots );
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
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
  const lineMats: LineMaterial[] = [];
  const borderMat = new LineMaterial({ color: GOLD.getHex(), linewidth: 1.6, transparent: true, opacity: 0.95, worldUnits: false });
  lineMats.push(borderMat);
  for (const p of nigeria.polygons as Ring[][]) {
    const pts = p[0].flatMap(([lon, lat]) => { const [x, y] = project(lon, lat); return [x, NIGERIA_H + 0.006, -y]; });
    const g = new LineGeometry();
    g.setPositions(pts);
    scene.add(new Line2(g, borderMat));
  }

  // A faint 1° graticule on the sea.
  const grid: number[] = [];
  for (let lon = -6; lon <= 22; lon++) { const [x0, y0] = project(lon, -4), [x1, y1] = project(lon, 20); grid.push(x0, 0, -y0, x1, 0, -y1); }
  for (let lat = -4; lat <= 20; lat++) { const [x0, y0] = project(-6, lat), [x1, y1] = project(22, lat); grid.push(x0, 0, -y0, x1, 0, -y1); }
  const gridGeo = new BufferGeometry();
  gridGeo.setAttribute("position", new Float32BufferAttribute(grid, 3));
  const gridMat = new LineBasicMaterial({ color: 0x8fa7c8, transparent: true, opacity: 0.08, depthWrite: false });
  scene.add(new LineSegments(gridGeo, gridMat));

  // ---------- Lagos and the street (OpenStreetMap) ----------
  const TOP = NIGERIA_H;
  // Lagos State outline.
  const lagosMat = new LineMaterial({ color: GOLD.getHex(), linewidth: 1.3, transparent: true, opacity: 0, worldUnits: false, depthTest: false });
  lineMats.push(lagosMat);
  for (const r of osm.lagos as Ring[]) {
    const g = new LineGeometry();
    g.setPositions(r.flatMap(([lon, lat]) => { const [x, y] = project(lon, lat); return [x, TOP + 0.0006, -y]; }));
    const l = new Line2(g, lagosMat); l.renderOrder = 3; scene.add(l);
  }
  // Sea south of the real coastline (Natural Earth's coast is ~1 km off at street scale), and the
  // lagoon and other water. Coast pieces run west → east with land on the left; the sea polygon
  // closes them along the box's southern edge.
  const coast = (osm.coast as Ring[]).filter((l) => l.length > 1).sort((a, b) => a[0][0] - b[0][0]).flat();
  const sea: Ring[] = [];
  if (coast.length > 2) sea.push([...coast, [coast[coast.length - 1][0], 6.3], [coast[0][0], 6.3], coast[0]]);
  const seaMat = new MeshBasicMaterial({ color: 0x04193e, transparent: true, opacity: 0, depthWrite: false });
  const seaMesh = new Mesh(flat(sea, TOP + 0.00004), seaMat); seaMesh.renderOrder = 1; scene.add(seaMesh);
  const waterMat = new MeshBasicMaterial({ color: 0x0f3566, transparent: true, opacity: 0, depthWrite: false });
  const waterMesh = new Mesh(flat(osm.water as Ring[], TOP + 0.00005), waterMat); waterMesh.renderOrder = 1; scene.add(waterMesh);

  // Roads by class, one draw call each: expressways gold, then lighter to fainter as they get smaller.
  const CLASS_STYLE = [
    { color: 0xf4cd75, width: 2.6, show: [0.3, 0.4] },
    { color: 0xe6ecf5, width: 2.2, show: [0.3, 0.4] },
    { color: 0xc9d4e4, width: 1.8, show: [0.5, 0.6] },
    { color: 0xaab8cd, width: 1.5, show: [0.52, 0.62] },
    { color: 0x8a9dba, width: 1.2, show: [0.68, 0.78] },
    { color: 0x6c819f, width: 0.9, show: [0.72, 0.8] },
  ] as const;
  type Road = { name: string; cls: number; scope: string; pts: Ring };
  const roads = osm.roads as Road[];
  const roadLayers = CLASS_STYLE.map((st, cls) => {
    const pos: number[] = [];
    for (const r of roads) if (r.cls === cls) for (let i = 1; i < r.pts.length; i++) {
      const [ax, ay] = project(r.pts[i - 1][0], r.pts[i - 1][1]), [bx, by] = project(r.pts[i][0], r.pts[i][1]);
      pos.push(ax, TOP + 0.0001, -ay, bx, TOP + 0.0001, -by);
    }
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    const mat = new LineMaterial({ color: st.color, linewidth: st.width, transparent: true, opacity: 0, worldUnits: false, depthTest: false });
    lineMats.push(mat);
    const mesh = new LineSegments2(g, mat);
    mesh.renderOrder = 2 + (5 - cls) * 0.01;
    mesh.visible = pos.length > 0;
    scene.add(mesh);
    return { mesh, mat, st };
  });

  // Road labels: for each named road, its longest straight run (consecutive segments turning
  // < 12°), in world space; find-us.ts projects it, turns it upright and culls collisions.
  type Run = { name: string; cls: number; a: Vector3; b: Vector3; len: number };
  const runs = new Map<string, Run>();
  for (const r of roads) {
    if (!r.name || r.scope === "lagos" && r.cls > 0) continue;
    const pts = r.pts.map(([lon, lat]) => { const [x, y] = project(lon, lat); return new Vector3(x, TOP + 0.0001, -y); });
    let i0 = 0;
    for (let i = 1; i <= pts.length; i++) {
      const turn = i < pts.length - 1 ? (() => {
        const d0 = pts[i].clone().sub(pts[i - 1]).normalize(), d1 = pts[i + 1].clone().sub(pts[i]).normalize();
        return Math.acos(Math.min(1, Math.max(-1, d0.dot(d1))));
      })() : Infinity;
      if (turn > (12 * Math.PI) / 180 || i === pts.length) {
        const a = pts[i0], b = pts[Math.min(i, pts.length - 1)], len = a.distanceTo(b);
        const prev = runs.get(r.name);
        if (!prev || len > prev.len) runs.set(r.name, { name: r.name, cls: Math.min(prev?.cls ?? 9, r.cls), a, b, len });
        i0 = i;
      }
    }
  }

  // Places for labels: cities (country scale), suburbs (Lekki scale), estates and buildings nearby (street scale).
  const placeList: { name: string; kind: PlaceLabel["kind"]; at: Vector3; weight: number }[] = [];
  const at3 = (lon: number, lat: number, y: number) => { const [x, yy] = project(lon, lat); return new Vector3(x, y, -yy); };
  // Cities inside Nigeria only (the data's box also takes in Cameroon and Benin).
  const inside = (lon: number, lat: number) => (nigeria.polygons as Ring[][]).some((poly) => {
    let on = false;
    const r = poly[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > lat) !== (r[j][1] > lat) && lon < ((r[j][0] - r[i][0]) * (lat - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
    return on;
  });
  (osm.cities as { name: string; lon: number; lat: number; pop: number }[]).filter((c) => inside(c.lon, c.lat)).slice(0, 8).forEach((c, i) => placeList.push({ name: c.name, kind: "city", at: at3(c.lon, c.lat, NIGERIA_H), weight: 100 - i }));
  for (const p of osm.places as { name: string; kind: string; lon: number; lat: number }[]) {
    const local = !["suburb", "neighbourhood", "quarter", "town", "village"].includes(p.kind);
    placeList.push({ name: p.name, kind: local ? "local" : "place", at: at3(p.lon, p.lat, TOP + 0.0001), weight: local ? 10 : p.kind === "suburb" || p.kind === "town" ? 40 : 25 });
  }

  // The pin: gold head on a tapered point, a soft beam and pulsing rings on the ground.
  const [px, py] = project(pin.lon, pin.lat);
  const ground = new Vector3(px, NIGERIA_H + 0.00012, -py);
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
  pinGroup.renderOrder = 5;
  pinGroup.traverse((o) => (o.renderOrder = 5));
  scene.add(pinGroup);

  // ---------- Camera: framings by progress ----------
  type Rig = { tx: number; tz: number; dist: number; polar: number; az: number };
  let w = 1, h = 1, time = 0, side = true, progress = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const tanHalf = Math.tan((15 * Math.PI) / 180);
  const rigOf = (k: Key): Rig => {
    const [x, y] = project(k.lon, k.lat);
    // Distance that fits the framing's span in the share of the frame the map has.
    const dist = Math.max(k.w / 2 / (tanHalf * camera.aspect * (side ? 0.56 : 1)), k.h / 2 / tanHalf) * 1.02;
    return { tx: x, tz: -y, dist, polar: k.polar, az: k.az };
  };
  let rigs = KEYS.map(rigOf);
  function rigAt(p: number): Rig {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    const a = rigs[i], b = rigs[i + 1], s = smooth((p - KEYS[i].p) / (KEYS[i + 1].p - KEYS[i].p));
    const dist = Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * s);
    // The centre moves in step with the distance (most of the travel happens while far out), so
    // the destination never slides across the screen once it is close.
    const u = Math.abs(a.dist - b.dist) > 1e-9 ? (a.dist - dist) / (a.dist - b.dist) : s;
    const lerp = (x: number, y: number, t: number) => x + (y - x) * t;
    return { tx: lerp(a.tx, b.tx, u), tz: lerp(a.tz, b.tz, u), dist, polar: lerp(a.polar, b.polar, s), az: lerp(a.az, b.az, s) };
  }
  let current = rigAt(0);

  function placeCamera(r: Rig) {
    const az = r.az + Math.sin(time * 0.12) * 0.035 + pointer.sx * 0.05;
    const polar = r.polar + pointer.sy * 0.03;
    const s = Math.sin(polar) * r.dist;
    camera.position.set(r.tx + Math.sin(az) * s, NIGERIA_H + Math.cos(polar) * r.dist, r.tz + Math.cos(az) * s);
    camera.lookAt(r.tx, NIGERIA_H, r.tz);
    camera.near = Math.max(r.dist * 0.01, 1e-5);
    camera.far = r.dist * 30 + 60;
    camera.updateProjectionMatrix();
    // The pin keeps about the same size on screen at every zoom.
    pinGroup.scale.setScalar(Math.min(1.6, Math.max(1e-5, r.dist / 26)));
  }

  function layers(p: number) {
    uDots.value = 1 - span(p, 0.4, 0.58);
    lagosMat.opacity = 0.9 * span(p, 0.3, 0.4) * (1 - span(p, 0.6, 0.7));
    seaMat.opacity = span(p, 0.5, 0.6);
    waterMat.opacity = 0.95 * span(p, 0.48, 0.58);
    // Lines thicken a little as the camera closes in.
    const thick = 1 + span(p, 0.6, 1) * 1.1;
    roadLayers.forEach(({ mat, st, mesh }) => { mat.opacity = span(p, st.show[0], st.show[1]); mat.linewidth = st.width * thick; mesh.visible = mat.opacity > 0.01; });
    gridMat.opacity = 0.08 * (1 - span(p, 0.35, 0.5));
  }

  function resize() {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    side = w > 900; // copy sits left of the map on wide screens (matches the CSS)
    rigs = KEYS.map(rigOf);
    if (side) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.setViewOffset(w, h, 0, -h * 0.04, w, h);
    camera.updateProjectionMatrix();
    lineMats.forEach((m) => m.resolution.set(w, h));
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
  let shown = -1;
  function frame(dt: number) {
    time += dt;
    // Eased toward the scroll position, so wheel steps glide; a big jump seeks.
    if (shown < 0 || Math.abs(progress - shown) > 0.25) shown = progress;
    else shown += (progress - shown) * (1 - Math.exp(-dt * 7));
    current = rigAt(shown);
    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 2.5);
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 2.5);
    placeCamera(current);
    layers(shown);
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
  const sync = () => {
    const run = onScreen && !document.hidden;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { threshold: 0 });
  io.observe(host);
  document.addEventListener("visibilitychange", sync);

  // Compile with every layer visible (they fade in later), then draw the first frame.
  placeCamera(current);
  roadLayers.forEach(({ mesh }) => (mesh.visible = true));
  await renderer.compileAsync(scene, camera);
  layers(0);
  renderer.render(scene, camera);
  host.dataset.state = "ready";

  const v = new Vector3();
  const toScreen = (p: Vector3): ScreenPoint => {
    v.copy(p).project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  };
  const anchorPoints: Record<string, Vector3> = {
    pin: new Vector3(),
    ...Object.fromEntries(Object.entries(places).map(([k, p]) => { const [x, y] = project(p.lon, p.lat); return [k, new Vector3(x, NIGERIA_H, -y)]; })),
  };

  return {
    anchors() {
      anchorPoints.pin.copy(head.position).multiply(pinGroup.scale).add(pinGroup.position);
      return Object.fromEntries(Object.entries(anchorPoints).map(([k, p]) => [k, toScreen(p)]));
    },
    setProgress(p) { progress = clamp01(p); },
    labelCandidates() {
      const p = shown, out: { roads: RoadLabel[]; places: PlaceLabel[] } = { roads: [], places: [] };
      for (const r of runs.values()) {
        const show = span(p, CLASS_STYLE[r.cls].show[0], CLASS_STYLE[r.cls].show[1]);
        if (show < 0.6) continue;
        const a = toScreen(r.a), b = toScreen(r.b);
        if (!a.visible && !b.visible) continue;
        let angle = Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI);
        if (angle > 90) angle -= 180; else if (angle <= -90) angle += 180; // never upside down
        out.roads.push({ name: r.name, cls: r.cls, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle, length: Math.hypot(b.x - a.x, b.y - a.y) });
      }
      for (const pl of placeList) {
        const vis = pl.kind === "city" ? span(p, 0.08, 0.16) * (1 - span(p, 0.3, 0.38)) : pl.kind === "place" ? span(p, 0.52, 0.6) * (1 - span(p, 0.78, 0.86)) : span(p, 0.76, 0.84);
        if (vis < 0.6) continue;
        const s = toScreen(pl.at);
        if (s.visible) out.places.push({ name: pl.name, kind: pl.kind, x: s.x, y: s.y, weight: pl.weight });
      }
      return out;
    },
    onFrame(fn) { frameFns.push(fn); },
    dispose() {
      io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      host.parentElement?.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
      scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
      [otherMat, ngMat, segMat, gridMat, gold, dots, seaMat, waterMat, ...lineMats].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
