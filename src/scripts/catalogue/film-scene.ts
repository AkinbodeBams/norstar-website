// Three.js edition of the Meet film ("From one block to a street"), driven by scroll.
// Same story beats and copy as the Kling film, built live from catalogue models:
// seven products hang in a cloud of dust under the Meet copy, fall and land; hollow blocks
// raise the walls course by course; square pavers fill the compound; Lebanese blocks and
// ribs make the roof slab; a stone-dust wall and an interlock apron close the plot; the
// camera pulls back; an interlocking road and its junction are laid; two houses and a
// warehouse rise along it. Scroll position fully determines the scene (reversible); the
// only time-based motion is the hanging blocks turning and the dust drifting.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, SRGBColorSpace, Vector3,
  Euler, Fog,
} from "three";
import { FILM3D } from "../../content/story";
import { Batch, trim } from "./build-scene";
import { buildMesh, H, IB, L, loadTextures, materialsFor, modelFor, QS, SIZES } from "./geometry";
import { createStudio, visibleLoop } from "./studio";
import type { ModelType } from "../../data/products";

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const Y_AXIS = new Vector3(0, 1, 0);
const rotY = (a: number) => new Quaternion().setFromAxisAngle(Y_AXIS, a);
const ONE = () => new Vector3(1, 1, 1);
const BW = SIZES[9];

type Win = readonly [number, number];
type Opening = { span: [number, number]; c: [number, number] };
type Wall = { axis: "x" | "z"; fixed: number; openings: Opening[] };

/** One course of one wall: blocks along the wall, trimmed to half blocks at openings. */
function course(w: Wall, start: number, count: number, c: number, batch: Batch, win: Win, courses: number, centre: [number, number], drop = 5, dur = 0.06) {
  const openings = w.openings.filter((o) => c >= o.c[0] && c <= o.c[1]).map((o) => o.span);
  for (let i = 0; i < count; i++) {
    for (const [mid, len] of trim(start + L * (i + 0.5), L, openings)) {
      const x = w.axis === "x" ? mid : w.fixed, z = w.axis === "x" ? w.fixed : mid;
      const angle = (Math.atan2(z - centre[1], x - centre[0]) / (Math.PI * 2) + 1.25) % 1;
      batch.add(new Vector3(x, c * H + H / 2, z), rotY(w.axis === "x" ? 0 : Math.PI / 2), new Vector3(len / L, 1, 1), win, (c + angle) / courses, drop, false, dur);
    }
  }
}

/** A rectangular ring of walls (house or boundary wall), bonded with alternating corners. */
function walls(batch: Batch, o: { cx: number; cz: number; nx: number; nz: number; courses: number; win: Win; front?: Opening[]; back?: Opening[]; left?: Opening[]; right?: Opening[]; drop?: number; dur?: number }) {
  const HX = o.nx * L, HZ = o.nz * L;
  const front: Wall = { axis: "x", fixed: o.cz + HZ / 2 - BW / 2, openings: o.front ?? [] };
  const back: Wall = { axis: "x", fixed: o.cz - HZ / 2 + BW / 2, openings: o.back ?? [] };
  const left: Wall = { axis: "z", fixed: o.cx - HX / 2 + BW / 2, openings: o.left ?? [] };
  const right: Wall = { axis: "z", fixed: o.cx + HX / 2 - BW / 2, openings: o.right ?? [] };
  for (let c = 0; c < o.courses; c++) {
    const even = c % 2 === 0;
    for (const w of [front, back]) course(w, even ? o.cx - HX / 2 : o.cx - HX / 2 + BW, even ? o.nx : o.nx - 1, c, batch, o.win, o.courses, [o.cx, o.cz], o.drop, o.dur);
    for (const w of [left, right]) course(w, even ? o.cz - HZ / 2 + BW : o.cz - HZ / 2, even ? o.nz - 1 : o.nz, c, batch, o.win, o.courses, [o.cx, o.cz], o.drop, o.dur);
  }
  return { HX, HZ };
}

/** Soft radial texture for the ground glow and the dust sprites. */
function radial(size: number, stops: [number, string][]) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => grad.addColorStop(o, col));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export async function createFilmScene(host: HTMLElement) {
  await loadTextures();
  const coarse = matchMedia("(pointer: coarse)").matches;
  const studio = await createStudio(host, { shadowSpan: 60, maxDpr: coarse ? 1 : 1.25 });
  const { scene, sun } = studio;
  if (coarse) sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun.target);
  sun.shadow.camera.far = 420;
  studio.floor.material.opacity = 0.26;
  scene.fog = new Fog(0x0b2552, 420, 1100); // the far street fades into the page navy
  const camera = new PerspectiveCamera(30, 1, 0.5, 1400);
  const world = new Group();
  scene.add(world);

  // ---------- Materials ----------
  const wallMats = materialsFor("concrete"), fenceMats = materialsFor("stone"), slabMats = materialsFor("lebanese");
  const quadMats = materialsFor("quad"), kerbMats = materialsFor("iblock");
  const pathDark = materialsFor("ishape", "#555a5f"), pathWarm = materialsFor("ishape", "#b5523b");
  const roadMats = materialsFor("ishape", "#8b8780"), roadEdge = materialsFor("ishape", "#5b5d61");
  const beamMat = new MeshStandardMaterial({ color: 0xa9a7a1, roughness: 1, map: wallMats.main.map, bumpMap: wallMats.main.bumpMap, bumpScale: 0.8 });
  const doorMat = new MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.55, metalness: 0.35 });

  // ---------- Ground glow: a pool of lighter navy under the street, like the film's floor ----------
  const glow = new Mesh(new PlaneGeometry(760, 760), new MeshBasicMaterial({ map: radial(256, [[0, "rgba(64,112,190,0.42)"], [0.45, "rgba(30,70,140,0.18)"], [1, "rgba(3,23,58,0)"]]), transparent: true, depthWrite: false, toneMapped: false }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(40, -0.05, -70);
  glow.renderOrder = -1;
  scene.add(glow);

  // ---------- Seven catalogue products hang in the air (the film's first frame) ----------
  const hanging: { type: ModelType; size?: 9 | 6; at: [number, number, number]; rot: [number, number, number]; land: [number, number, number] }[] = [
    { type: "concrete", size: 9, at: [-15, 30, -2], rot: [0.5, 0.4, 0.2], land: [-17, 0, 8] },
    { type: "concrete", size: 6, at: [0, 31, 0], rot: [0.45, -0.2, 0.15], land: [-4, 0, 14] },
    { type: "lebanese", at: [15, 30, -3], rot: [0.55, -0.5, 0.25], land: [12, 0, 10] },
    { type: "stone", size: 9, at: [-21, 18, 2], rot: [0.35, 0.6, -0.3], land: [-24, 0, -6] },
    { type: "stone", size: 6, at: [-7, 17, 4], rot: [0.9, -0.3, 0.6], land: [-8, 0, -2] },
    { type: "iblock", at: [7, 18, 3], rot: [0.4, 0.5, -0.2], land: [6, 0, 0] },
    { type: "quad", at: [21, 17, 1], rot: [0.6, -0.4, 0.3], land: [22, 0, -4] },
  ];
  for (const b of hanging) { b.at[0] *= 0.8; b.at[1] -= 2; }
  const blocks = hanging.map((b, i) => {
    const m = modelFor(b.type, b.size ?? 9);
    const mesh = buildMesh(m, materialsFor(b.type));
    mesh.scale.setScalar(1.6);
    world.add(mesh);
    return { mesh, b, half: m.halfHeight * 1.6, spin: 0.18 + (i % 3) * 0.07, phase: i * 1.3, landYaw: (i * 0.9) % Math.PI };
  });

  // ---------- Dust: a burst around the hanging blocks and a slow haze over the whole street ----------
  const sprite = radial(64, [[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function cloud(n: number, box: [number, number, number, number, number, number], size: number, color: number, opacity: number) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = box[0] + rnd() * (box[1] - box[0]); pos[i * 3 + 1] = box[2] + Math.pow(rnd(), 1.4) * (box[3] - box[2]); pos[i * 3 + 2] = box[4] + rnd() * (box[5] - box[4]); }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    const pts = new Points(g, new PointsMaterial({ size, map: sprite, color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const burst = cloud(coarse ? 260 : 480, [-34, 34, 10, 40, -14, 14], 0.42, 0xe8d8b4, 0.85);
  const haze = cloud(coarse ? 380 : 760, [-140, 240, 0, 70, -280, 90], 0.75, 0xf4cd75, 0.5);
  burst.position.y = 0; haze.position.y = 0;

  // ---------- The house (same plan as the 3D build story) ----------
  const HC = -4, HXn = 12, HZn = 8, COURSES = 11, HX = HXn * L, HZ = HZn * L, FRONT = HC + HZ / 2;
  const houseWalls = new Batch(modelFor("concrete", 9, true).geos, [wallMats.main], true);
  walls(houseWalls, {
    cx: 0, cz: HC, nx: HXn, nz: HZn, courses: COURSES, win: FILM3D.walls,
    front: [{ span: [-3.9, 3.9], c: [0, 8] }, { span: [-17.6, -9.8], c: [4, 7] }, { span: [9.8, 17.6], c: [4, 7] }],
    back: [{ span: [-3.9, 3.9], c: [4, 7] }], left: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }], right: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }],
  });

  // Compound: square split-face pavers spread out from the house; an interlocking path to the door.
  const quad = modelFor("quad");
  const ground = new Batch(quad.geos, [quadMats.base!, quadMats.main, quadMats.main, quadMats.main, quadMats.main], false);
  const pitch = QS.S + 0.1;
  for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) {
    const x = -8.5 * pitch + i * pitch, z = -6.5 * pitch + j * pitch;
    if (Math.abs(x) < pitch && z > FRONT) continue;
    ground.add(new Vector3(x, QS.h / 2, z), new Quaternion(), ONE(), FILM3D.ground, Math.hypot(x, z - HC) / 48, 1.4, true, 0.22);
  }
  const ishape = modelFor("ishape");
  const pathA = new Batch(ishape.geos, [pathDark.main], false), pathB = new Batch(ishape.geos, [pathWarm.main], false);
  for (let r = 0; r * 1.55 + FRONT + 1 < 6.5 * pitch + QS.S / 2; r++) {
    const z = FRONT + 1 + r * 1.55;
    for (const x of [-2.45, 0, 2.45]) (x === 0 ? pathB : pathA).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), [FILM3D.ground[0] + 0.03, FILM3D.ground[1]], r / 12, 3, false, 0.3);
  }

  // Roof slab: Lebanese blocks between concrete ribs, a ring beam on the walls.
  const slab = new Batch(modelFor("lebanese", 9, true).geos, [slabMats.main], true);
  const topY = COURSES * H, rows = 11, inner = HZ - 2 * BW, rowPitch = inner / rows;
  for (let r = 0; r < rows; r++) for (let i = 0; i < 11; i++) {
    slab.add(new Vector3(-HX / 2 + BW + L * (i + 0.5), topY + H / 2, HC - HZ / 2 + BW + rowPitch * (r + 0.5)), new Quaternion(), ONE(), [FILM3D.slab[0], FILM3D.slab[1] - 0.02], (r + i / 11) / rows, 6, false, 0.12);
  }
  const beams = new Batch([new BoxGeometry(1, 1, 1)], [beamMat], true);
  const beam = (x: number, y: number, z: number, sx: number, sy: number, sz: number, win: Win, o: number, drop = 3) =>
    beams.add(new Vector3(x, y + sy / 2, z), new Quaternion(), new Vector3(sx, sy, sz), win, o, drop, true, 0.5);
  const ringWin: Win = [FILM3D.slab[1] - 0.035, FILM3D.slab[1]];
  beam(0, topY, FRONT - BW / 2, HX, H, BW, ringWin, 0); beam(0, topY, HC - HZ / 2 + BW / 2, HX, H, BW, ringWin, 0.2);
  beam(-HX / 2 + BW / 2, topY, HC, BW, H, HZ - 2 * BW, ringWin, 0.4); beam(HX / 2 - BW / 2, topY, HC, BW, H, HZ - 2 * BW, ringWin, 0.6);
  for (let r = 1; r < rows; r++) beam(0, topY, HC - HZ / 2 + BW + rowPitch * r, HX - 2 * BW, H * 0.96, rowPitch - BW, ringWin, 0.7 + (r / rows) * 0.3);

  // Boundary: a stone-dust wall with a gate, interlock kerbs along the path, an interlock apron outside.
  const fence = new Batch(modelFor("stone", 9, true).geos, [fenceMats.main], true);
  const FXn = 20, FZn = 16, FX = (FXn * L) / 2, FZ = (FZn * L) / 2;
  walls(fence, { cx: 0, cz: 0, nx: FXn, nz: FZn, courses: 3, win: FILM3D.fence, front: [{ span: [-4.6, 4.6], c: [0, 3] }] });
  const kerb = new Batch(modelFor("iblock").geos, [kerbMats.main, kerbMats.main], true);
  for (const x of [-4.95, 4.95]) for (let k = 0; k < 4; k++) kerb.add(new Vector3(x, IB.H / 2, FRONT + 2.6 + k * 3.8), rotY(Math.PI / 2), ONE(), [FILM3D.fence[1] - 0.04, FILM3D.fence[1]], k / 4 + (x > 0 ? 0.1 : 0), 4, false, 0.4);

  const road = new Batch(ishape.geos, [roadMats.main], false), edge = new Batch(ishape.geos, [roadEdge.main], false);
  const AP = 3, APW = AP * 1.55; // apron: three rows of interlocking pavers around the wall
  const apronOrder = (x: number, z: number) => (Math.atan2(z, x) / (Math.PI * 2) + 1.25) % 1;
  for (let x = -FX - APW + 1.225; x < FX + APW; x += 2.45) for (let r = 0; r < AP; r++) for (const side of [1, -1]) {
    const z = side * (FZ + 0.775 + r * 1.55);
    (r === AP - 1 ? edge : road).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), FILM3D.apron, apronOrder(x, z), 2.5, false, 0.25);
  }
  for (let z = -FZ + 1.225; z < FZ; z += 2.45) for (let r = 0; r < AP; r++) for (const side of [1, -1]) {
    const x = side * (FX + 0.775 + r * 1.55);
    (r === AP - 1 ? edge : road).add(new Vector3(x, 0.3, z), rotY(Math.PI / 2), ONE(), FILM3D.apron, apronOrder(x, z), 2.5, false, 0.25);
  }

  // ---------- The street: an interlocking road from the plot, a junction, two houses and a warehouse ----------
  const RX = FX + APW + 6.4, ROAD_W = 5, R0 = FZ + APW, R1 = -196, JZ = -128;
  const roadLen = R0 - R1;
  for (let z = R0 - 0.775; z > R1; z -= 1.55) for (let c = 0; c < ROAD_W; c++) {
    const x = RX + (c - (ROAD_W - 1) / 2) * 2.45;
    (c === 0 || c === ROAD_W - 1 ? edge : road).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), FILM3D.road, (R0 - z) / roadLen, 2.5, false, 0.08);
  }
  const J1 = RX + 160, half = (ROAD_W * 2.45) / 2;
  for (let x = RX + half + 0.775; x < J1; x += 1.55) for (let c = 0; c < ROAD_W; c++) {
    const z = JZ + (c - (ROAD_W - 1) / 2) * 2.45;
    (c === 0 || c === ROAD_W - 1 ? edge : road).add(new Vector3(x, 0.3, z), rotY(Math.PI / 2), ONE(), FILM3D.junction, (x - RX) / (J1 - RX), 2.5, false, 0.08);
  }

  const [h0, h1] = FILM3D.houses, hs = (h1 - h0) / 10;
  const streetWalls = new Batch(modelFor("concrete", 9, true).geos, [wallMats.main], true);
  const streetFence = new Batch(modelFor("stone", 9, true).geos, [fenceMats.main], true);
  const doors = new Batch([new BoxGeometry(1, 1, 1)], [doorMat], false);
  const smallHouse = (cx: number, cz: number, start: number) => {
    const nx = 8, nz = 6, courses = 8, win: Win = [start, start + hs * 6];
    const { HX: hx, HZ: hz } = walls(streetWalls, {
      cx, cz, nx, nz, courses, win, drop: 4, dur: 0.08,
      front: [{ span: [cx - 2, cx + 2], c: [0, 5] }, { span: [cx - 13, cx - 7], c: [3, 5] }, { span: [cx + 7, cx + 13], c: [3, 5] }],
      left: [{ span: [cz - 3, cz + 3], c: [3, 5] }], right: [{ span: [cz - 3, cz + 3], c: [3, 5] }],
    });
    beam(cx, courses * H, cz, hx + 0.6, H, hz + 0.6, [start + hs * 6, start + hs * 7.5], 0, 4);
    walls(streetFence, { cx, cz: cz + 3, nx: 12, nz: 10, courses: 2, win: [start + hs * 2, start + hs * 7], drop: 3, dur: 0.1, front: [{ span: [cx - 3.5, cx + 3.5], c: [0, 2] }] });
  };
  smallHouse(RX - 42, -82, h0);
  smallHouse(RX + 46, -78, h0 + hs * 0.8);
  // Warehouse beyond the junction, its roller door facing the road.
  {
    const cx = RX + 56, cz = -180, nx = 12, nz = 9, courses = 10, start = h0 + hs * 1.6, win: Win = [start, start + hs * 6.5];
    const { HX: wx, HZ: wz } = walls(streetWalls, {
      cx, cz, nx, nz, courses, win, drop: 4, dur: 0.06,
      front: [{ span: [cx - 7.8, cx + 7.8], c: [0, 7] }], left: [{ span: [cz - 6, cz + 6], c: [6, 7] }], right: [{ span: [cz - 6, cz + 6], c: [6, 7] }],
    });
    beam(cx, courses * H, cz, wx + 0.6, H, wz + 0.6, [start + hs * 6.5, start + hs * 8], 0, 4);
    doors.add(new Vector3(cx, 4 * H, cz + wz / 2 - BW / 2), new Quaternion(), new Vector3(15.6, 8 * H, BW * 0.5), [start + hs * 6.6, start + hs * 8.2], 0, 0, true, 1);
    walls(streetFence, { cx: cx - 10, cz: cz + 4, nx: 6, nz: 13, courses: 2, win: [start + hs * 3, start + hs * 8], drop: 3, dur: 0.1, front: [{ span: [cx - 22, cx + 2], c: [0, 2] }] });
  }

  const batches = [houseWalls, ground, pathA, pathB, slab, beams, fence, kerb, road, edge, streetWalls, streetFence, doors];
  batches.forEach((b) => b.mount(world));

  // ---------- Camera path: [progress, target x, y, z, distance, elevation, azimuth] ----------
  const KEYS: [number, number, number, number, number, number, number][] = [
    [0.0, 0, 21, 0, 74, 0.1, 0.0], [0.05, 0, 21, 0, 74, 0.12, 0.08],
    [0.13, 0, 4, 2, 96, 0.36, 0.22], [0.16, 0, 7, -2, 128, 0.44, 0.42],
    [0.3, 0, 9, -2, 128, 0.5, 0.14], [0.37, 0, 9, 0, 140, 0.66, -0.1],
    [0.43, 0, 11, 0, 152, 0.62, -0.32], [0.53, 4, 7, 4, 168, 0.4, -0.55],
    [0.6, 4, 7, 4, 168, 0.38, -0.66], [0.68, 44, 0, -66, 318, 0.5, -0.44],
    [0.78, 40, 0, -66, 400, 0.7, -0.36], [0.86, 60, 0, -104, 372, 0.52, -0.3], [0.95, 62, 0, -84, 345, 0.34, -0.7],
    [1.0, 62, 0, -82, 340, 0.32, -0.78],
  ];
  let aspect = 1, w = 1, h = 1, shadowSpan = 60;
  studio.onResize((W, Hh) => { w = W; h = Hh; aspect = W / Hh; camera.aspect = aspect; camera.updateProjectionMatrix(); });
  const target = new Vector3();
  function placeCamera(p: number) {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = smooth((p - a[0]) / (b[0] - a[0]));
    const mix = (k: number) => a[k] + (b[k] - a[k]) * t;
    let dist = mix(4);
    if (aspect < 1) dist /= Math.pow(aspect, 0.9);
    target.set(mix(1), mix(2), mix(3));
    const el = mix(5), az = mix(6);
    camera.position.set(target.x + dist * Math.cos(el) * Math.sin(az), target.y + dist * Math.sin(el), target.z + dist * Math.cos(el) * Math.cos(az));
    camera.lookAt(target);
    // Wide: the scene sits right of centre (copy on the left). Portrait: it sits high (copy below).
    const meetShift = 1 - smooth((p - 0.04) / 0.1);
    if (aspect > 1.1) camera.setViewOffset(w, h, -w * (0.13 + 0.07 * meetShift), 0, w, h);
    else camera.setViewOffset(w, h, 0, h * (0.12 - 0.3 * meetShift), w, h);
    // The sun's shadow box follows the camera so the street keeps its shadows as it widens.
    const span = Math.min(240, Math.max(56, mix(4) * 0.55));
    sun.target.position.set(target.x, 0, target.z);
    sun.position.set(target.x + 38 * (span / 60), 84 * (span / 60), target.z + 54 * (span / 60));
    if (Math.abs(span - shadowSpan) > 0.5) {
      shadowSpan = span;
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 420 * (span / 60) });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }

  // ---------- Hanging blocks: turn in the air, fall, bounce, then give way to the walls ----------
  const q0 = new Quaternion(), q1 = new Quaternion(), e = new Euler();
  function placeBlocks(p: number, time: number) {
    const [f0, f1] = FILM3D.fall, [v0, v1] = FILM3D.vanish;
    const gone = smooth((p - v0) / (v1 - v0));
    blocks.forEach((bk, i) => {
      const { b } = bk;
      const k = clamp01((p - (f0 + i * 0.005)) / (f1 - f0 - 0.035));
      const fall = clamp01(k / 0.8), land = k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) * 1.4 * (1 - fall * 0.3) : 0;
      const bob = Math.sin(time * 0.8 + bk.phase) * 0.5 * (1 - fall);
      const x = b.at[0] + (b.land[0] - b.at[0]) * fall, z = b.at[2] + (b.land[2] - b.at[2]) * fall;
      const y = b.at[1] + bob + (bk.half - b.at[1]) * fall * fall + land - gone * bk.half * 2;
      bk.mesh.position.set(x, y, z);
      const spin = time * bk.spin;
      q0.setFromEuler(e.set(b.rot[0] + spin * 0.6, b.rot[1] + spin, b.rot[2] + spin * 0.3));
      q1.setFromEuler(e.set(0, bk.landYaw, 0));
      bk.mesh.quaternion.slerpQuaternions(q0, q1, smooth(fall));
      bk.mesh.scale.setScalar(1.6 * Math.max(0.0001, 1 - gone));
      bk.mesh.visible = gone < 1;
    });
    // The dust burst spreads and settles as the blocks fall.
    const f = clamp01((p - f0) / (f1 - f0 + 0.04));
    burst.scale.set(1 + f * 0.8, 1 - f * 0.65, 1 + f * 0.8);
    burst.position.y = -f * 6;
    (burst.material as PointsMaterial).opacity = 0.85 * (1 - smooth(f));
    burst.visible = f < 1;
    burst.rotation.y = time * 0.02;
    haze.rotation.y = Math.sin(time * 0.03) * 0.015;
    haze.position.y = Math.sin(time * 0.2) * 1.2;
    studio.floor.material.opacity = 0.26 * smooth((p - f0) / 0.06);
  }

  let progress = 0, shown = -1, time = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render(p: number) {
    placeBlocks(p, time);
    batches.forEach((b) => b.update(p));
    placeCamera(p);
    studio.render(camera);
  }
  // Adaptive resolution: if frames run long, render at 1× instead of the display's density.
  let slow = 0, frames = 0;
  const stop = visibleLoop(host, (dt) => {
    if (dt > 0 && progress !== shown) {
      frames++; if (dt > 0.024) slow++;
      if (frames >= 40) {
        if (slow > 14 && studio.renderer.getPixelRatio() > 1) { studio.renderer.setPixelRatio(1); const sz = studio.size(); studio.renderer.setSize(sz.w, sz.h, false); }
        frames = slow = 0;
      }
    }
    // Time only moves the scene while blocks hang in the air (and the haze drifts with it).
    const alive = progress < FILM3D.fall[1] && !reduced.matches;
    if (alive) time += dt;
    if (alive || progress !== shown) { render(progress); shown = progress; }
  });
  render(0);
  scene.traverse((o: Object3D) => {
    const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
    for (const t of [mat?.map, mat?.bumpMap]) if (t) studio.renderer.initTexture(t);
  });
  await studio.compile(camera);
  host.dataset.state = "ready";
  return {
    profile(p: number) { const t = performance.now(); render(p); studio.renderer.getContext().finish(); return { ms: performance.now() - t, calls: studio.renderer.info.render.calls, tris: studio.renderer.info.render.triangles }; },
    setProgress(p: number) { progress = clamp01(p); },
    dispose() { stop(); studio.dispose(); },
  };
}
