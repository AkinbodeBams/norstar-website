// Our solutions: one small building site, told by scroll progress p (0 … 5, one unit per step):
//  0  a single 9-inch hollow block turns in the air;
//  1  set-out lines are drawn on the ground and the block settles as the first corner of the
//     first course, which is laid along them;
//  2  the plan: a block-module grid and the walls drawn in gold, course by course, full height;
//  3  in the yard, pallets are made up (hollow blocks, hexagon pavers, I-shape pavers) and a
//     delivery route is drawn to the site;
//  4  the pallets arrive, the walls rise into the drawing and a hexagon-paver apron is laid
//     while the pallets empty;
//  5  the finished stage, from a wider view; past 5 the scene dissolves into the page.
// Real catalogue geometry and materials (catalogue/geometry.ts) under the page's one look
// (studio.ts → look.ts). Its own renderer and canvas, on this page only.
import {
  BoxGeometry, BufferGeometry, DoubleSide, DynamicDrawUsage, EdgesGeometry, Euler, Float32BufferAttribute, Group,
  InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Quaternion, Vector3, type Material,
} from "three";
import { createStudio } from "./catalogue/studio";
import { buildMesh, H, L, loadTextures, materialsFor, modelFor, SIZES } from "./catalogue/geometry";

const GOLD = 0xf4cd75;
const W = SIZES[9], J = 0.06, CH = H + J;       // 9-inch wall, mortar joint, course height
const COURSES = 7, X = 6 * L, Z = 4 * L;          // outer plan: 6 × 4 blocks
const HH = COURSES * CH;
const YARD = new Vector3(46, 0, 0), SITE = new Vector3(20, 0, 0);

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const ease = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Brick { x: number; y: number; z: number; ry: number; sx: number; course: number }

/** Running bond with alternating corners: front/back walls run through on even courses, the
 *  sides on odd ones. Each run is filled with whole blocks, trimmed evenly to fit (cut blocks). */
function wallPlan() {
  const out: Brick[] = [];
  const run = (c: number, a: number, b: number, fixed: number, alongX: boolean, reverse: boolean) => {
    const n = Math.round((b - a) / L), step = (b - a) / n, sx = (step - J) / L, y = c * CH + H / 2;
    for (let k = 0; k < n; k++) {
      const u = a + step * ((reverse ? n - 1 - k : k) + 0.5);
      out.push(alongX ? { x: u, y, z: fixed, ry: 0, sx, course: c } : { x: fixed, y, z: u, ry: Math.PI / 2, sx, course: c });
    }
  };
  for (let c = 0; c < COURSES; c++) {
    const through = c % 2 === 0, fx = through ? X / 2 : X / 2 - W, sz = through ? Z / 2 - W : Z / 2;
    run(c, -fx, fx, Z / 2 - W / 2, true, false);        // front, left → right
    run(c, -sz, sz, X / 2 - W / 2, false, true);        // right side, front → back
    run(c, -fx, fx, -(Z / 2 - W / 2), true, true);      // back, right → left
    run(c, -sz, sz, -(X / 2 - W / 2), false, false);    // left side, back → front
  }
  return out;
}

/** Flat ribbons on the ground (lines that stay visible at any pixel ratio), drawn in order. */
function ribbon(segs: number[][], width: number, pieces: number, dash = false) {
  const pos: number[] = [];
  segs.forEach(([x0, z0, x1, z1], s) => {
    if (dash && s % 2) return;
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1, nx = (-dz / len) * width / 2, nz = (dx / len) * width / 2;
    for (let k = 0; k < pieces; k++) {
      const a = k / pieces, b = (k + 1) / pieces;
      const ax = x0 + dx * a, az = z0 + dz * a, bx = x0 + dx * b, bz = z0 + dz * b;
      pos.push(ax + nx, 0, az + nz, ax - nx, 0, az - nz, bx + nx, 0, bz + nz, bx + nx, 0, bz + nz, ax - nx, 0, az - nz, bx - nx, 0, bz - nz);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const quads = pos.length / 18;
  const mat = new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new Mesh(geo, mat);
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  return { mesh, draw: (f: number) => geo.setDrawRange(0, Math.round(clamp(f) * quads) * 6) };
}
const rect = (x0: number, z0: number, x1: number, z1: number) => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];

function goldLines(pos: number[], alpha?: number[]) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  if (alpha) geo.setAttribute("color", new Float32BufferAttribute(alpha.flatMap((a) => [0.957, 0.804, 0.459, a]), 4));
  const mat = new LineBasicMaterial({ color: alpha ? 0xffffff : GOLD, vertexColors: !!alpha, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  return new LineSegments(geo, mat);
}

const M = new Matrix4(), Q = new Quaternion(), E = new Euler(), P = new Vector3(), S = new Vector3();
function place(mesh: InstancedMesh, i: number, x: number, y: number, z: number, ry: number, sx: number, s: number) {
  Q.setFromEuler(E.set(0, ry, 0));
  M.compose(P.set(x, y, z), Q, S.set(sx * s, s, s));
  mesh.setMatrixAt(i, M);
}
function instanced(geo: BufferGeometry, mat: Material, n: number) {
  const m = new InstancedMesh(geo, mat, n);
  m.castShadow = m.receiveShadow = true;
  m.instanceMatrix.setUsage(DynamicDrawUsage);
  m.frustumCulled = false; // instances move far from where they were first measured
  return m;
}
/** Staggered arrival of item k of n over the window [a, b]: 0 → not yet, 1 → in place. */
const stagger = (p: number, a: number, b: number, k: number, n: number) => {
  const w = (b - a) * 0.22, start = a + (b - a - w) * (n > 1 ? k / (n - 1) : 0);
  return clamp((p - start) / w);
};

// Camera keys, one per step: target, azimuth (from +z towards +x), elevation, distance.
const KEYS = [
  { t: [-3, 6, 4], az: 0.35, el: 0.16, d: 15 },
  { t: [0, 0.5, 1], az: 0.6, el: 0.62, d: 58 },
  { t: [0, 3, 1], az: 0.25, el: 1.02, d: 68 },
  { t: [40, 1.5, 2], az: -0.25, el: 0.5, d: 50 },
  { t: [4, 3, 4], az: -0.3, el: 0.42, d: 62 },
  { t: [6, 3, 3], az: -0.4, el: 0.36, d: 66 },
] as const;

export async function createSolutionsScene(host: HTMLElement, o: { sides: number[]; progress: number }) {
  await loadTextures();
  const studio = await createStudio(host, { shadowSpan: 34 });
  const { scene, sun } = studio;
  studio.contact.visible = false;
  // One fixed shadow box over the site and the yard: it never moves, so shadows never crawl.
  const centre = new Vector3(16, 0, 3);
  sun.target.position.add(centre);
  sun.position.add(centre);

  const camera = new PerspectiveCamera(35, 1, 0.5, 600);
  let w = 1, h = 1, last = NaN;
  studio.onResize((nw, nh) => { w = nw; h = nh; camera.aspect = w / h; last = NaN; });

  // ---- The block and the walls ----
  const concrete = materialsFor("concrete");
  const plan = wallPlan();
  const first = plan[0];
  const hero = buildMesh(modelFor("concrete", 9), concrete) as Mesh;
  scene.add(hero);
  const bricks = plan.slice(1);
  const walls = instanced(modelFor("concrete", 9, true).geos[0], concrete.main, bricks.length);
  scene.add(walls);
  const course0 = bricks.filter((b) => b.course === 0).length, upper = bricks.length - course0;

  // ---- Set-out lines, grid and the drawing ----
  const ext = 2.6, ox = X / 2, oz = Z / 2, ix = X / 2 - W, iz = Z / 2 - W;
  const setout = ribbon([
    [-ox - ext, oz, ox + ext, oz], [ox, oz + ext, ox, -oz - ext], [ox + ext, -oz, -ox - ext, -oz], [-ox, -oz - ext, -ox, oz + ext],
    ...rect(-ix, -iz, ix, iz),
  ], 0.1, 14);
  scene.add(setout.mesh);

  const grid: number[] = [], alpha: number[] = [];
  const g0 = [-8 * L, -6 * L], g1 = [16 * L, 8 * L], fade = (x: number, z: number) => clamp(1 - Math.hypot((x - 14) / 70, (z - 2) / 34)) ** 1.5;
  for (let x = g0[0]; x <= g1[0] + 1e-6; x += L) { grid.push(x, 0.02, g0[1], x, 0.02, g1[1]); alpha.push(fade(x, g0[1]), fade(x, g1[1])); }
  for (let z = g0[1]; z <= g1[1] + 1e-6; z += L) { grid.push(g0[0], 0.02, z, g1[0], 0.02, z); alpha.push(fade(g0[0], z), fade(g1[0], z)); }
  const gridLines = goldLines(grid, alpha);
  scene.add(gridLines);

  // The walls as drawn: each wall's outline plus the course lines on its faces.
  const drawn: number[] = [];
  const box = (sx: number, sz: number, cx: number, cz: number) => {
    const e = new EdgesGeometry(new BoxGeometry(sx, HH, sz).translate(cx, HH / 2, cz)).getAttribute("position");
    for (let i = 0; i < e.count; i++) drawn.push(e.getX(i), e.getY(i), e.getZ(i));
  };
  box(X, W, 0, oz - W / 2); box(X, W, 0, -(oz - W / 2)); box(W, Z - 2 * W, ox - W / 2, 0); box(W, Z - 2 * W, -(ox - W / 2), 0);
  for (let c = 1; c < COURSES; c++) {
    const y = c * CH;
    for (const [x0, z0, x1, z1] of rect(-ox, -oz, ox, oz)) drawn.push(x0, y, z0, x1, y, z1);
  }
  const ghost = goldLines(drawn);
  scene.add(ghost);
  // A dimension line along the front, with end ticks.
  const dz = oz + 3.4;
  const dims = goldLines([-ox, 0.03, dz, ox, 0.03, dz, -ox, 0.03, dz - 0.8, -ox, 0.03, dz + 0.8, ox, 0.03, dz - 0.8, ox, 0.03, dz + 0.8]);
  scene.add(dims);

  // ---- Yard, pallets and the route ----
  const timber = new MeshStandardMaterial({ color: 0x5b4733, roughness: 0.9 });
  const pallets = new Group();
  scene.add(pallets);
  const deckGeo = new BoxGeometry(1, 0.3, 1).translate(0, 0.55, 0), runnerGeo = new BoxGeometry(0.5, 0.4, 1).translate(0, 0.2, 0);
  const pallet = (wx: number, dz: number, cz: number) => {
    const deck = new Mesh(deckGeo, timber);
    deck.scale.set(wx, 1, dz);
    deck.position.z = cz;
    pallets.add(deck);
    for (const x of [-wx / 2 + 0.3, 0, wx / 2 - 0.3]) {
      const r = new Mesh(runnerGeo, timber);
      r.scale.z = dz;
      r.position.set(x, 0, cz);
      pallets.add(r);
    }
    for (const m of pallets.children) (m as Mesh).castShadow = (m as Mesh).receiveShadow = true;
  };
  const TOP = 0.7;
  // Hollow blocks: length along z, 2 × 2 a layer, 3 layers.
  pallet(4.2, 8.2, -5);
  const stackB: number[][] = [];
  for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) stackB.push([(i - 0.5) * (W + 0.05), TOP + H / 2 + l * H, -5 + (k - 0.5) * (L + 0.05), Math.PI / 2]);
  // Hexagon pavers: 2 × 2 a layer, 8 layers. I-shape pavers: the same.
  const hexModel = modelFor("hexagon"), ishModel = modelFor("ishape");
  const PH = 0.6;
  pallet(5.4, 4.2, 2.8);
  pallet(5.4, 4.2, 8);
  const stackH: number[][] = [], stackI: number[][] = [];
  for (let l = 0; l < 8; l++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
    stackH.push([(i - 0.5) * 2.66, TOP + PH / 2 + l * PH, 2.8 + (k - 0.5) * 1.74, 0]);
    stackI.push([(i - 0.5) * 2.45, TOP + PH / 2 + l * PH, 8 + (k - 0.5) * 1.55, 0]);
  }
  // Paver colours from the story's own palette (catalogue preview colours).
  const hexMats = materialsFor("hexagon", "#8b8780"), ishMats = materialsFor("ishape", "#b5523b");
  const palB = instanced(modelFor("concrete", 9, true).geos[0], concrete.main, stackB.length);
  const palH = instanced(hexModel.geos[0], hexMats.main, stackH.length);
  const palI = instanced(ishModel.geos[0], ishMats.main, stackI.length);
  pallets.add(palB, palH, palI);
  const stacks = [[palB, stackB], [palH, stackH], [palI, stackI]] as const;
  const stackTotal = stackB.length + stackH.length + stackI.length;

  const yard = ribbon(rect(-3.7, -10, 3.7, 10.8), 0.1, 10);
  yard.mesh.position.x = YARD.x;
  scene.add(yard.mesh);
  const route: number[][] = [];
  const a = [YARD.x - 4.5, 13.5], c = [32, 17.5], b = [SITE.x - 3.5, 13.5];
  let prev = a;
  for (let i = 1; i <= 36; i++) {
    const t = i / 36, u = 1 - t;
    const q = [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
    route.push([prev[0], prev[1], q[0], q[1]]);
    prev = q;
  }
  const routeLine = ribbon(route, 0.16, 1, true);
  scene.add(routeLine.mesh);

  // ---- The apron: hexagon pavers in front of the building ----
  const apron: number[][] = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) apron.push([-10.9 + i * 1.98, PH / 2, oz + 2.4 + j * 1.76 + (i % 2 ? 0.88 : 0)]);
  apron.sort((p, q) => p[2] - q[2] || p[0] - q[0]);
  const paving = instanced(hexModel.geos[0], hexMats.main, apron.length);
  scene.add(paving);

  // ---- Frame ----
  const F = new Vector3(KEYS[0].t[0], KEYS[0].t[1], KEYS[0].t[2]);
  let spin = 0.6, time = 0;
  const T = new Vector3();

  function update(p: number) {
    // The block: turning in the air, then down onto its place as the first corner of course 0.
    const down = ease(p, 0.35, 0.95);
    const rest = 2 * Math.PI * Math.round(spin / (2 * Math.PI));
    hero.position.set(lerp(F.x, first.x, down), lerp(F.y + Math.sin(time * 0.9) * 0.18, first.y, down) + Math.sin(down * Math.PI) * 1.2, lerp(F.z, first.z, down));
    hero.rotation.set((1 - down) * 0.22, lerp(spin, rest, down), (1 - down) * -0.1);
    hero.scale.set(lerp(1, first.sx, down), 1, 1);

    // The walls: the first course along the set-out lines, the rest on site.
    let k0 = 0, k1 = 0;
    bricks.forEach((b, i) => {
      const t = b.course === 0 ? stagger(p, 0.9, 1.6, k0++, course0) : stagger(p, 3.85, 4.6, k1++, upper);
      const s = t > 0 ? 0.75 + 0.25 * t : 0;
      place(walls, i, b.x, b.y + (1 - t) ** 2 * 1.2, b.z, b.ry, b.sx, s);
    });
    walls.instanceMatrix.needsUpdate = true;

    // The drawing.
    setout.draw(ease(p, 0.25, 0.9));
    (setout.mesh.material as MeshBasicMaterial).opacity = 0.9 * ease(p, 0.15, 0.4) * (1 - 0.75 * ease(p, 3.9, 4.6));
    (gridLines.material as LineBasicMaterial).opacity = 0.42 * ease(p, 1.2, 1.8) * (1 - 0.65 * ease(p, 3.7, 4.5));
    ghost.scale.y = Math.max(0.001, ease(p, 1.4, 2.2));
    (ghost.material as LineBasicMaterial).opacity = 0.75 * ease(p, 1.3, 1.7) * (1 - 0.85 * ease(p, 4.2, 4.9));
    (dims.material as LineBasicMaterial).opacity = 0.7 * ease(p, 1.6, 2.0) * (1 - ease(p, 3.6, 4.2));

    // The yard: pallets made up, the route drawn, the delivery, then the stacks used on site.
    yard.draw(ease(p, 2.3, 2.6));
    (yard.mesh.material as MeshBasicMaterial).opacity = 0.8 * ease(p, 2.25, 2.4) * (1 - ease(p, 3.9, 4.3));
    routeLine.draw(ease(p, 2.85, 3.35));
    (routeLine.mesh.material as MeshBasicMaterial).opacity = 0.9 * ease(p, 2.8, 2.95) * (1 - ease(p, 3.9, 4.3));
    pallets.position.lerpVectors(YARD, SITE, ease(p, 3.3, 3.9));
    pallets.visible = p > 2.2;
    const usedB = Math.floor(clamp((p - 3.85) / 0.75) * stackB.length), usedH = Math.floor(clamp((p - 4.15) / 0.65) * stackH.length);
    let n = 0;
    for (const [mesh, items] of stacks) {
      const used = mesh === palB ? usedB : mesh === palH ? usedH : 0;
      items.forEach(([x, y, z, ry], i) => {
        const t = stagger(p, 2.4, 3.2, n++, stackTotal);
        const gone = i >= items.length - used;
        place(mesh, i, x, y + (1 - t) ** 2 * 3, z, ry, 1, t > 0 && !gone ? 0.8 + 0.2 * t : 0);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    // The apron, laid out from the building.
    apron.forEach(([x, y, z], i) => {
      const t = stagger(p, 4.15, 4.8, i, apron.length);
      place(paving, i, x, y + (1 - t) ** 2 * 1.5, z, 0, 1, t > 0 ? 0.8 + 0.2 * t : 0);
    });
    paving.instanceMatrix.needsUpdate = true;

    // Camera: between the two nearest keys, eased; the subject sits opposite the copy.
    const pc = clamp(p, 0, KEYS.length - 1), i0 = Math.min(Math.floor(pc), KEYS.length - 2), f = smooth(pc - i0);
    const k0k = KEYS[i0], k1k = KEYS[i0 + 1];
    T.set(lerp(k0k.t[0], k1k.t[0], f), lerp(k0k.t[1], k1k.t[1], f), lerp(k0k.t[2], k1k.t[2], f));
    const az = lerp(k0k.az, k1k.az, f), el = lerp(k0k.el, k1k.el, f), aspect = w / h;
    const d = lerp(k0k.d, k1k.d, f) * (aspect < 1 ? 1 + (1 - aspect) * 1.8 : 1);
    camera.position.set(T.x + d * Math.sin(az) * Math.cos(el), T.y + d * Math.sin(el), T.z + d * Math.cos(az) * Math.cos(el));
    camera.lookAt(T);
    const si = Math.min(Math.floor(pc), o.sides.length - 2);
    const side = lerp(o.sides[si] ?? 1, o.sides[si + 1] ?? 1, smooth(pc - si));
    if (w < 900) camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    else camera.setViewOffset(w, h, -side * w * 0.2, 0, w, h);
    camera.updateProjectionMatrix();

    host.style.opacity = String(1 - ease(p, 5.2, 5.7));
  }

  update(o.progress);
  pallets.visible = true; // compile every program now, so nothing links mid-scroll
  await studio.compile(camera);
  update(o.progress);

  return {
    /** Draws the frame for progress p. Returns true while the scene animates by itself. */
    frame(p: number, dt: number) {
      const idle = p < 0.35; // the block turns in the air until it starts down
      if (idle) { spin += dt * 0.35; time += dt; }
      if (p === last && !idle) return false;
      last = p;
      update(p);
      if (host.style.opacity !== "0") studio.render(camera);
      return idle;
    },
    resize() { last = NaN; },
  };
}
