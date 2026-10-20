// "All it takes is a block": one scroll-driven scene. The Meet ring turns; its
// blocks fall out of the ring; pavers spread across the ground; hollow blocks rise
// course by course into walls with door and window openings; Lebanese blocks fill
// the slab; stone-dust blocks close the yard. Every block is a catalogue model,
// drawn with instancing. Scroll position fully determines the scene (reversible).
import {
  BoxGeometry, Color, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Quaternion, TorusGeometry, Vector3, type BufferGeometry, type Material, type Object3D,
} from "three";
import { products } from "../../data/products";
import { buildMesh, H, IB, L, loadTextures, materialsFor, modelFor, PAVER_H, QS, SIZES } from "./geometry";
import { createStudio, visibleLoop } from "./studio";

import { BEATS } from "../../content/story";

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };

interface Item { p: Vector3; q: Quaternion; s: Vector3; t0: number; t1: number; drop: number; grow: boolean; c?: Color }
/** Several instanced meshes (one per sub-geometry) sharing one list of animated placements. */
export class Batch {
  items: Item[] = [];
  meshes: InstancedMesh[] = [];
  constructor(private geos: BufferGeometry[], private mats: Material[], private shadows = true) {}
  add(p: Vector3, q: Quaternion, s: Vector3, win: readonly [number, number], order: number, drop: number, grow = false, dur = 0.2) {
    const [a, b] = win, t0 = a + clamp01(order) * (b - a) * (1 - dur);
    const item: Item = { p, q, s, t0, t1: t0 + (b - a) * dur, drop, grow };
    this.items.push(item);
    this.lo = Math.min(this.lo, t0); this.hi = Math.max(this.hi, t0 + (b - a) * dur);
    return item;
  }
  /** `vary`: per-block brightness spread (no two cast blocks are quite the same shade).
   *  Items given a colour (`item.c`) carry it on the sub-meshes listed in `tinted`. */
  mount(parent: Object3D, vary = 0, tinted: number[] = [0]) {
    this.items.sort((x, y) => x.t0 - y.t0); // draw only blocks that have appeared (see update)
    let seed = 3 + this.items.length;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const shade = this.items.map(() => { const v = 1 + (rnd() - 0.5) * 2 * vary, warm = (rnd() - 0.5) * vary * 0.5; return new Color(v + warm, v, v - warm); });
    this.meshes = this.geos.map((g, i) => {
      const m = new InstancedMesh(g, this.mats[i] ?? this.mats[0], Math.max(1, this.items.length));
      m.castShadow = this.shadows; m.receiveShadow = true; m.frustumCulled = false;
      const own = tinted.includes(i) && this.items.some((it) => it.c);
      if (vary || own) shade.forEach((c, k) => m.setColorAt(k, own && this.items[k].c ? c.clone().multiply(this.items[k].c!) : c));
      parent.add(m);
      return m;
    });
  }
  private lo = Infinity; private hi = -Infinity; private last = -1;
  private m = new Matrix4(); private pos = new Vector3(); private sc = new Vector3(); private q = new Quaternion(); private tilt = new Quaternion(); private e = new Euler();
  update(p: number) {
    // Nothing moves if both the last and current progress sit wholly before or after this batch.
    const a = Math.min(p, this.last), b = Math.max(p, this.last);
    if (this.last >= 0 && (b < this.lo || a > this.hi)) { this.last = p; return false; }
    const prev = this.last;
    this.last = p;
    this.items.forEach((it, i) => {
      // Settled (or not yet started) at both the last and this progress: its matrix is unchanged.
      if (prev >= 0 && ((prev >= it.t1 && p >= it.t1) || (prev <= it.t0 && p <= it.t0))) return;
      const k = (p - it.t0) / (it.t1 - it.t0);
      if (k <= 0) this.m.makeScale(0, 0, 0);
      else {
        const e = ease(k);
        this.pos.copy(it.p); this.pos.y += (1 - e) * it.drop;
        this.sc.copy(it.s).multiplyScalar(it.grow ? 0.35 + 0.65 * e : 1);
        this.tilt.setFromEuler(this.e.set((1 - e) * 0.35, (1 - e) * 0.5, 0));
        this.q.copy(it.q).multiply(this.tilt);
        this.m.compose(this.pos, this.q, this.sc);
      }
      for (const mesh of this.meshes) mesh.setMatrixAt(i, this.m);
    });
    // Items are sorted by start, so everything past the first unstarted block is hidden: don't draw it.
    let visible = 0;
    while (visible < this.items.length && this.items[visible].t0 < p) visible++;
    for (const mesh of this.meshes) { mesh.instanceMatrix.needsUpdate = true; mesh.count = visible; mesh.visible = visible > 0; }
    return true;
  }
}

const Y_AXIS = new Vector3(0, 1, 0);
const rotY = (a: number) => new Quaternion().setFromAxisAngle(Y_AXIS, a);
const ONE = () => new Vector3(1, 1, 1);

/** Subtract openings from a block's span; returns kept [centre, length] pieces (half blocks at openings). */
export function trim(c: number, len: number, openings: [number, number][]) {
  let parts: [number, number][] = [[c - len / 2, c + len / 2]];
  for (const [o0, o1] of openings) {
    parts = parts.flatMap(([s0, s1]) => {
      if (o1 <= s0 || o0 >= s1) return [[s0, s1] as [number, number]];
      const out: [number, number][] = [];
      if (o0 > s0) out.push([s0, o0]);
      if (o1 < s1) out.push([o1, s1]);
      return out;
    });
  }
  return parts.filter(([s0, s1]) => s1 - s0 >= 0.9).map(([s0, s1]) => [(s0 + s1) / 2, s1 - s0] as const);
}

export async function createBuildScene(host: HTMLElement) {
  await loadTextures();
  const studio = await createStudio(host, { shadowSpan: 50, maxDpr: 1.25 });
  const { scene, sun } = studio;
  sun.position.set(38, 84, 54);
  sun.shadow.camera.far = 240;
  sun.shadow.camera.updateProjectionMatrix();
  studio.floor.material.opacity = 0.26;
  const camera = new PerspectiveCamera(30, 1, 0.5, 600);
  const world = new Group();
  scene.add(world);

  // ---------- The Meet ring (full-detail models) ----------
  const RING_Y = 30, R = 10.5;
  const ring = new Group();
  ring.position.y = RING_Y;
  world.add(ring);
  const ringPieces = products.map((p, i) => {
    const m = modelFor(p.type, "size" in p && p.size === "6 inch" ? 6 : 9);
    const mesh = buildMesh(m, materialsFor(p.type, "colour" in p ? p.colour : undefined));
    const a = (i / products.length) * Math.PI * 2;
    const base = new Vector3(Math.cos(a) * R, m.halfHeight, Math.sin(a) * R);
    mesh.position.copy(base);
    mesh.rotation.y = -a + Math.PI / 2;
    ring.add(mesh);
    return { mesh, base, rot: mesh.rotation.y, half: m.halfHeight };
  });
  const guideMat = new MeshBasicMaterial({ color: 0xf4cd75, transparent: true, opacity: 0.8, toneMapped: false });
  const guide = new Mesh(new TorusGeometry(R, 0.045, 6, 200), guideMat);
  guide.rotation.x = Math.PI / 2;
  guide.position.y = 0.03;
  ring.add(guide);

  // ---------- Materials ----------
  const wallMats = materialsFor("concrete"), fenceMats = materialsFor("stone"), slabMats = materialsFor("lebanese");
  const quadMats = materialsFor("quad");
  const pathDark = materialsFor("ishape", "#555a5f"), pathWarm = materialsFor("ishape", "#b5523b");
  const kerbMats = materialsFor("iblock");
  const beamMat = new MeshStandardMaterial({ color: 0xa9a7a1, roughness: 1, map: wallMats.main.map, bumpMap: wallMats.main.bumpMap, bumpScale: 0.8 });

  // ---------- Ground: square split-face pavers ripple out; interlocking path to the door ----------
  const BW = SIZES[9], HX = 12 * L, HZ = 8 * L, HC = -4, COURSES = 11;
  const FRONT = HC + HZ / 2;
  const quad = modelFor("quad");
  const ground = new Batch(quad.geos, [quadMats.base!, quadMats.main, quadMats.main, quadMats.main, quadMats.main], false);
  const pitch = QS.S + 0.1;
  for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) {
    const x = -8.5 * pitch + i * pitch, z = -6.5 * pitch + j * pitch;
    if (Math.abs(x) < pitch && z > FRONT) continue; // leave room for the path
    const d = Math.hypot(x, z - HC) / 48;
    ground.add(new Vector3(x, QS.h / 2, z), new Quaternion(), ONE(), BEATS.ground, d, 1.4, true, 0.22);
  }
  const ishape = modelFor("ishape");
  const pathA = new Batch(ishape.geos, [pathDark.main]), pathB = new Batch(ishape.geos, [pathWarm.main]);
  for (let r = 0; r * 1.55 + FRONT + 1 < 6.5 * pitch + QS.S / 2; r++) {
    const z = FRONT + 1 + r * 1.55;
    for (const x of [-2.45, 0, 2.45]) (x === 0 ? pathB : pathA).add(new Vector3(x, PAVER_H / 2, z), new Quaternion(), ONE(), BEATS.path, r / 12, 3, false, 0.3);
  }

  // ---------- Walls: hollow blocks, course by course ----------
  const walls = new Batch(modelFor("concrete", 9, true).geos, [wallMats.main], true);
  type Wall = { axis: "x" | "z"; fixed: number; openings: { span: [number, number]; c: [number, number] }[] };
  const front: Wall = { axis: "x", fixed: FRONT - BW / 2, openings: [{ span: [-3.9, 3.9], c: [0, 8] }, { span: [-17.6, -9.8], c: [4, 7] }, { span: [9.8, 17.6], c: [4, 7] }] };
  const back: Wall = { axis: "x", fixed: HC - HZ / 2 + BW / 2, openings: [{ span: [-3.9, 3.9], c: [4, 7] }] };
  const left: Wall = { axis: "z", fixed: -HX / 2 + BW / 2, openings: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }] };
  const right: Wall = { axis: "z", fixed: HX / 2 - BW / 2, openings: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }] };
  const run = (w: Wall, start: number, count: number, course: number, batch: Batch, win: readonly [number, number], courses: number, centre: [number, number]) => {
    const openings = w.openings.filter((o) => course >= o.c[0] && course <= o.c[1]).map((o) => o.span);
    for (let i = 0; i < count; i++) {
      for (const [c, len] of trim(start + L * (i + 0.5), L, openings)) {
        const x = w.axis === "x" ? c : w.fixed, z = w.axis === "x" ? w.fixed : c;
        const angle = (Math.atan2(z - centre[1], x - centre[0]) / (Math.PI * 2) + 1.25) % 1;
        batch.add(new Vector3(x, course * H + H / 2, z), rotY(w.axis === "x" ? 0 : Math.PI / 2), new Vector3(len / L, 1, 1), win, (course + angle) / courses, 5, false, 0.06);
      }
    }
  };
  for (let c = 0; c < COURSES; c++) {
    const even = c % 2 === 0; // corners alternate so joints stagger like real bonding
    for (const w of [front, back]) run(w, even ? -HX / 2 : -HX / 2 + BW, even ? 12 : 11, c, walls, BEATS.walls, COURSES, [0, HC]);
    for (const w of [left, right]) run(w, even ? HC - HZ / 2 + BW : HC - HZ / 2, even ? 7 : 8, c, walls, BEATS.walls, COURSES, [0, HC]);
  }

  // ---------- Slab: Lebanese blocks between concrete ribs, ring beam on top of the walls ----------
  const slab = new Batch(modelFor("lebanese", 9, true).geos, [slabMats.main], true);
  const topY = COURSES * H, rows = 11, inner = HZ - 2 * BW, rowPitch = inner / rows;
  for (let r = 0; r < rows; r++) for (let i = 0; i < 11; i++) {
    const x = -HX / 2 + BW + L * (i + 0.5), z = HC - HZ / 2 + BW + rowPitch * (r + 0.5);
    slab.add(new Vector3(x, topY + H / 2, z), new Quaternion(), ONE(), [BEATS.slab[0], BEATS.slab[1] - 0.03], (r + i / 11) / rows, 6, false, 0.12);
  }
  const beams = new Batch([new BoxGeometry(1, 1, 1)], [beamMat], true);
  const beam = (x: number, z: number, sx: number, sz: number, sy: number, o: number) =>
    beams.add(new Vector3(x, topY + sy / 2, z), new Quaternion(), new Vector3(sx, sy, sz), [BEATS.slab[1] - 0.05, BEATS.slab[1]], o, 3, true, 0.5);
  beam(0, FRONT - BW / 2, HX, BW, H, 0); beam(0, HC - HZ / 2 + BW / 2, HX, BW, H, 0.2);
  beam(-HX / 2 + BW / 2, HC, BW, HZ - 2 * BW, H, 0.4); beam(HX / 2 - BW / 2, HC, BW, HZ - 2 * BW, H, 0.6);
  for (let r = 1; r < rows; r++) beam(0, HC - HZ / 2 + BW + rowPitch * r, HX - 2 * BW, rowPitch - BW, H * 0.96, 0.7 + r / rows * 0.3);

  // ---------- Yard: stone-dust fence with a gate, interlock kerb along the path ----------
  const fence = new Batch(modelFor("stone", 9, true).geos, [fenceMats.main], true);
  const FX = 39, FZ = 32, FC = 3;
  const gate = [{ span: [-4.6, 4.6] as [number, number], c: [0, FC] as [number, number] }];
  const fFront: Wall = { axis: "x", fixed: FZ - BW / 2, openings: gate }, fBack: Wall = { axis: "x", fixed: -FZ + BW / 2, openings: [] };
  const fLeft: Wall = { axis: "z", fixed: -FX + BW / 2, openings: [] }, fRight: Wall = { axis: "z", fixed: FX - BW / 2, openings: [] };
  for (let c = 0; c < FC; c++) {
    const even = c % 2 === 0;
    for (const w of [fFront, fBack]) run(w, even ? -FX : -FX + BW, even ? 20 : 19, c, fence, BEATS.fence, FC, [0, 0]);
    for (const w of [fLeft, fRight]) run(w, even ? -FZ + BW : -FZ, even ? 15 : 16, c, fence, BEATS.fence, FC, [0, 0]);
  }
  const kerb = new Batch(modelFor("iblock").geos, [kerbMats.main, kerbMats.main], true);
  for (const x of [-4.95, 4.95]) for (let k = 0; k < 4; k++) kerb.add(new Vector3(x, IB.H / 2, FRONT + 2.6 + k * 3.8), rotY(Math.PI / 2), ONE(), BEATS.kerb, k / 4 + (x > 0 ? 0.1 : 0), 4, false, 0.4);

  const batches = [ground, pathA, pathB, walls, slab, beams, fence, kerb];
  batches.forEach((b) => b.mount(world));

  // ---------- Camera path ----------
  // [progress, target y, distance, elevation, azimuth]
  const KEYS: [number, number, number, number, number][] = [
    [0.0, RING_Y - 1, 66, 0.5, 0.0], [0.1, RING_Y - 1, 66, 0.5, 0.12], [0.24, 2, 138, 0.72, 0.3],
    [0.38, 5, 130, 0.52, 0.55], [0.64, 10, 134, 0.52, 0.35], [0.76, 13, 142, 0.66, 0.0],
    [0.9, 8, 168, 0.58, -0.45], [1.0, 8, 176, 0.55, -0.62], // finish front-left: door, path and gate in view
  ];
  let aspect = 1, w = 1, h = 1;
  studio.onResize((W, Hh) => { w = W; h = Hh; aspect = W / Hh; camera.aspect = aspect; camera.updateProjectionMatrix(); });
  const target = new Vector3();
  function placeCamera(p: number) {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = smooth((p - a[0]) / (b[0] - a[0]));
    const mix = (k: number) => a[k] + (b[k] - a[k]) * t;
    let dist = mix(2);
    if (aspect < 1) dist /= Math.pow(aspect, 0.95);
    target.set(0, mix(1), p < 0.2 ? 0 : HC * 0.5);
    const el = mix(3), az = mix(4);
    camera.position.set(target.x + dist * Math.cos(el) * Math.sin(az), target.y + dist * Math.sin(el), target.z + dist * Math.cos(el) * Math.cos(az));
    camera.lookAt(target);
    // Wide: scene sits right of centre (copy on the left). Portrait: scene sits high (copy below).
    const meetShift = 1 - smooth((p - 0.06) / 0.12);
    if (document.documentElement.hasAttribute("data-frame")) camera.clearViewOffset(); // centred stills for film keyframes
    else if (aspect > 1.1) camera.setViewOffset(w, h, -w * (0.15 + 0.05 * meetShift), 0, w, h);
    else camera.setViewOffset(w, h, 0, h * (0.14 - 0.34 * meetShift), w, h); // Meet: ring below the copy
  }

  // ---------- Ring blocks fall out of the ring ----------
  function placeRing(p: number) {
    const [f0, f1] = BEATS.fall;
    ringPieces.forEach((rp, i) => {
      const k = clamp01((p - (f0 + i * 0.004)) / (f1 - f0 - 0.06));
      const drop = (RING_Y - 0.4) * k * k;
      rp.mesh.position.set(rp.base.x * (1 + 0.5 * k), rp.base.y - drop, rp.base.z * (1 + 0.5 * k));
      rp.mesh.rotation.set(k * 2.2 * ((i % 3) - 1), rp.rot + k * 1.5, k * 1.4 * ((i % 2) * 2 - 1));
      const s = k < 0.86 ? 1 : Math.max(0.0001, 1 - (k - 0.86) / 0.14);
      rp.mesh.scale.setScalar(s);
    });
    guideMat.opacity = 0.8 * (1 - smooth((p - f0) / 0.05));
    studio.floor.material.opacity = 0.26 * smooth((p - f0) / 0.1); // no stray ring shadow far below during Meet
    guide.visible = guideMat.opacity > 0.01;
  }

  let progress = 0, shown = -1, ringAngle = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render(p: number) {
    placeRing(p);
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
    const spinning = progress < BEATS.meet && !reduced.matches && !document.documentElement.hasAttribute("data-capture");
    if (spinning) { ringAngle += ((Math.PI * 2) / 20) * dt; ring.rotation.y = ringAngle; }
    if (spinning || progress !== shown) { render(progress); shown = progress; }
  });
  render(0);
  // Upload every texture now, so none uploads mid-scroll when its material first appears.
  scene.traverse((o) => {
    const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
    for (const t of [mat?.map, mat?.bumpMap]) if (t) studio.renderer.initTexture(t);
  });
  await studio.renderer.compileAsync(scene, camera);
  host.dataset.state = "ready";
  return {
    /** Dev aid: time one full render at a given progress. */
    profile(p: number) { const t = performance.now(); render(p); studio.renderer.getContext().finish(); return { ms: performance.now() - t, calls: studio.renderer.info.render.calls, tris: studio.renderer.info.render.triangles }; },
    setProgress(p: number) { progress = clamp01(p); },
    dispose() { stop(); studio.dispose(); },
  };
}
