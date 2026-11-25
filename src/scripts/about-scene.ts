// About us: one building growing with the page, told by scroll progress p (0 … 7, one unit per step):
//  0  Purpose: a single 9-inch hollow block turns in the air, then comes down as the first corner;
//  1–5 the five values: the first course is laid along gold set-out lines, then one more course of
//     the front and right walls rises for each value (six courses in all); the hexagon-paver
//     apron is laid across the front during "Win As One";
//  6  Products: a route is drawn and pallets of hollow blocks, hexagon pavers and I-shape pavers
//     slide in beside the site, while the drawing of the rest of the building appears;
//  7  EPC: the back and left walls rise into the drawing as the pallets empty; past 7 the scene
//     dissolves;
//  8–20 health and safety: the scene turns to a stage far from the site and shows one matt gold
//     icon per point (hse-scene.ts), built piece by piece as its step arrives and taken apart as it
//     leaves; past 20 the scene dissolves into the page.
// Real catalogue geometry and materials (catalogue/geometry.ts) under the page's one look
// (studio.ts → look.ts). Its own renderer and canvas, on this page only. Same construction as
// solutions-scene.ts, with its own plan and timing.
import {
  BoxGeometry, BufferGeometry, DoubleSide, DynamicDrawUsage, EdgesGeometry, Euler, Float32BufferAttribute, Group,
  InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Quaternion, Vector3, type Material,
} from "three";
import { createStudio } from "./catalogue/studio";
import { buildIcon, type Icon, poseIcon } from "./hse-scene";
import { buildMesh, H, L, loadTextures, materialsFor, modelFor, SIZES } from "./catalogue/geometry";
import { PILLARS, RULES } from "../content/hse";

const GOLD = 0xf4cd75;
const W = SIZES[9], J = 0.06, CH = H + J;
const COURSES = 6, X = 8 * L, Z = 4 * L;
const HH = COURSES * CH;
const YARD = new Vector3(80, 0, 0), SITE = new Vector3(25, 0, 0);

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const ease = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Brick { x: number; y: number; z: number; ry: number; sx: number; course: number; late: boolean }

/** Running bond with alternating corners (as in Our solutions). The front and right walls are
 *  built first; the back and left walls are `late`, raised at the end from the drawing. */
function wallPlan() {
  const out: Brick[] = [];
  const run = (c: number, a: number, b: number, fixed: number, alongX: boolean, reverse: boolean, late: boolean) => {
    const n = Math.round((b - a) / L), step = (b - a) / n, sx = (step - J) / L, y = c * CH + H / 2;
    for (let k = 0; k < n; k++) {
      const u = a + step * ((reverse ? n - 1 - k : k) + 0.5);
      out.push(alongX ? { x: u, y, z: fixed, ry: 0, sx, course: c, late } : { x: fixed, y, z: u, ry: Math.PI / 2, sx, course: c, late });
    }
  };
  for (let c = 0; c < COURSES; c++) {
    const through = c % 2 === 0, fx = through ? X / 2 : X / 2 - W, sz = through ? Z / 2 - W : Z / 2;
    run(c, -fx, fx, Z / 2 - W / 2, true, false, false);
    run(c, -sz, sz, X / 2 - W / 2, false, true, false);
    run(c, -fx, fx, -(Z / 2 - W / 2), true, true, true);
    run(c, -sz, sz, -(X / 2 - W / 2), false, false, true);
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
  { t: [0, 3, 2], az: 0.5, el: 0.5, d: 74 },
  { t: [0, 5, 2], az: 0.15, el: 0.35, d: 66 },
  { t: [-4, 4, 3], az: -0.3, el: 0.5, d: 70 },
  { t: [0, 3, 8], az: 0.1, el: 0.78, d: 68 },
  { t: [2, 4, 0], az: -0.6, el: 0.3, d: 64 },
  { t: [10, 3, 2], az: -0.35, el: 0.42, d: 100 },
  { t: [4, 4, 0], az: 0.3, el: 0.55, d: 100 },
] as const;

export async function createAboutScene(host: HTMLElement, o: { sides: number[]; progress: number }) {
  await loadTextures();
  const studio = await createStudio(host, { shadowSpan: 54 });
  const { scene, sun } = studio;
  studio.contact.visible = false;
  // One fixed shadow box over the site and the pallets: it never moves, so shadows never crawl.
  const centre = new Vector3(8, 0, 3);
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
  const course0 = bricks.filter((b) => !b.late && b.course === 0).length;
  const lateCount = bricks.filter((b) => b.late).length;
  const perCourse = new Map<number, number>();
  for (const b of bricks) if (!b.late && b.course > 0) perCourse.set(b.course, (perCourse.get(b.course) ?? 0) + 1);

  // ---- Set-out lines, grid and the drawing ----
  const ext = 2.6, ox = X / 2, oz = Z / 2, ix = X / 2 - W, iz = Z / 2 - W;
  const setout = ribbon([
    [-ox - ext, oz, ox + ext, oz], [ox, oz + ext, ox, -oz - ext], [ox + ext, -oz, -ox - ext, -oz], [-ox, -oz - ext, -ox, oz + ext],
    ...rect(-ix, -iz, ix, iz),
  ], 0.1, 14);
  scene.add(setout.mesh);

  const grid: number[] = [], alpha: number[] = [];
  const g0 = [-12 * L, -7 * L], g1 = [14 * L, 9 * L], fade = (x: number, z: number) => clamp(1 - Math.hypot((x - 6) / 74, (z - 2) / 36)) ** 1.5;
  for (let x = g0[0]; x <= g1[0] + 1e-6; x += L) { grid.push(x, 0.02, g0[1], x, 0.02, g1[1]); alpha.push(fade(x, g0[1]), fade(x, g1[1])); }
  for (let z = g0[1]; z <= g1[1] + 1e-6; z += L) { grid.push(g0[0], 0.02, z, g1[0], 0.02, z); alpha.push(fade(g0[0], z), fade(g1[0], z)); }
  const gridLines = goldLines(grid, alpha);
  scene.add(gridLines);

  // The back and left walls as drawn: each wall's outline plus the course lines on its faces.
  const drawn: number[] = [];
  const box = (sx: number, sz: number, cx: number, cz: number) => {
    const e = new EdgesGeometry(new BoxGeometry(sx, HH, sz).translate(cx, HH / 2, cz)).getAttribute("position");
    for (let i = 0; i < e.count; i++) drawn.push(e.getX(i), e.getY(i), e.getZ(i));
  };
  box(X, W, 0, -(oz - W / 2)); box(W, Z - 2 * W, -(ox - W / 2), 0);
  for (let c = 1; c < COURSES; c++) {
    const y = c * CH;
    drawn.push(-ox, y, -oz, ox, y, -oz, -ox, y, -oz, -ox, y, oz);
  }
  const ghost = goldLines(drawn);
  scene.add(ghost);
  const dz = oz + 3.4;
  const dims = goldLines([-ox, 0.03, dz, ox, 0.03, dz, -ox, 0.03, dz - 0.8, -ox, 0.03, dz + 0.8, ox, 0.03, dz - 0.8, ox, 0.03, dz + 0.8]);
  scene.add(dims);

  // ---- Pallets and the route ----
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
  pallet(4.2, 8.2, -5);
  const stackB: number[][] = [];
  for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) stackB.push([(i - 0.5) * (W + 0.05), TOP + H / 2 + l * H, -5 + (k - 0.5) * (L + 0.05), Math.PI / 2]);
  const hexModel = modelFor("hexagon"), ishModel = modelFor("ishape");
  const PH = 0.6;
  pallet(5.4, 4.2, 2.8);
  pallet(5.4, 4.2, 8);
  const stackH: number[][] = [], stackI: number[][] = [];
  for (let l = 0; l < 8; l++) for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
    stackH.push([(i - 0.5) * 2.66, TOP + PH / 2 + l * PH, 2.8 + (k - 0.5) * 1.74, 0]);
    stackI.push([(i - 0.5) * 2.45, TOP + PH / 2 + l * PH, 8 + (k - 0.5) * 1.55, 0]);
  }
  const hexMats = materialsFor("hexagon", "#8b8780"), ishMats = materialsFor("ishape", "#b5523b");
  const palB = instanced(modelFor("concrete", 9, true).geos[0], concrete.main, stackB.length);
  const palH = instanced(hexModel.geos[0], hexMats.main, stackH.length);
  const palI = instanced(ishModel.geos[0], ishMats.main, stackI.length);
  pallets.add(palB, palH, palI);
  const stacks = [[palB, stackB], [palH, stackH], [palI, stackI]] as const;
  const stackTotal = stackB.length + stackH.length + stackI.length;

  // The delivery route runs straight in along the line the pallets travel.
  const route = ribbon(Array.from({ length: 24 }, (_, i) => [YARD.x - (i / 24) * (YARD.x - SITE.x + 6), -0.4, YARD.x - ((i + 1) / 24) * (YARD.x - SITE.x + 6), -0.4]), 0.18, 1, true);
  scene.add(route.mesh);

  // ---- The apron: hexagon pavers in front of the building ----
  const apron: number[][] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 15; i++) apron.push([-13.9 + i * 1.98, PH / 2, oz + 2.4 + j * 1.76 + (i % 2 ? 0.88 : 0)]);
  apron.sort((p, q) => p[2] - q[2] || p[0] - q[0]);
  const paving = instanced(hexModel.geos[0], hexMats.main, apron.length);
  scene.add(paving);

  // ---- Health and safety icons, on a stage of their own ----
  const STAGE = new Vector3(300, 0, 0), HSE0 = 8;
  const icons: Icon[] = [...PILLARS.map((it) => ({ name: it.icon, label: it.name })), ...RULES.map((it) => ({ name: it.icon, label: it.name }))].map(({ name }, i) => buildIcon(name, i + 1));
  const lastStep = HSE0 + icons.length - 1;
  for (const ic of icons) { ic.group.position.copy(STAGE); ic.group.visible = false; scene.add(ic.group); }

  // ---- Frame ----
  const F = new Vector3(KEYS[0].t[0], KEYS[0].t[1], KEYS[0].t[2]);
  let spin = 0.6, time = 0;
  const T = new Vector3();

  function update(p: number) {
    // The block: turning in the air, then down onto its place as the first corner of course 0.
    const down = ease(p, 0.2, 0.7);
    const rest = 2 * Math.PI * Math.round(spin / (2 * Math.PI));
    hero.position.set(lerp(F.x, first.x, down), lerp(F.y + Math.sin(time * 0.9) * 0.18, first.y, down) + Math.sin(down * Math.PI) * 1.2, lerp(F.z, first.z, down));
    hero.rotation.set((1 - down) * 0.22, lerp(spin, rest, down), (1 - down) * -0.1);
    hero.scale.set(lerp(1, first.sx, down), 1, 1);

    // The walls: course 0 along the set-out lines, one more course of the front and right walls
    // for each value, then the back and left walls from the drawing.
    let k0 = 0, kl = 0;
    const kc = new Map<number, number>();
    bricks.forEach((b, i) => {
      let t: number;
      if (b.late) t = stagger(p, 6.45, 7.15, kl++, lateCount);
      else if (b.course === 0) t = stagger(p, 0.55, 1.0, k0++, course0);
      else { const k = kc.get(b.course) ?? 0; kc.set(b.course, k + 1); t = stagger(p, b.course - 0.25, b.course + 0.3, k, perCourse.get(b.course)!); }
      const s = t > 0 ? 0.75 + 0.25 * t : 0;
      place(walls, i, b.x, b.y + (1 - t) ** 2 * 1.2, b.z, b.ry, b.sx, s);
    });
    walls.instanceMatrix.needsUpdate = true;

    // The drawing.
    setout.draw(ease(p, 0.15, 0.7));
    (setout.mesh.material as MeshBasicMaterial).opacity = 0.9 * ease(p, 0.1, 0.3) * (1 - 0.75 * ease(p, 1.4, 2.3));
    (gridLines.material as LineBasicMaterial).opacity = 0.42 * ease(p, 5.4, 6.1) * (1 - 0.65 * ease(p, 6.8, 7.3));
    ghost.scale.y = Math.max(0.001, ease(p, 5.7, 6.4));
    (ghost.material as LineBasicMaterial).opacity = 0.75 * ease(p, 5.6, 6.0) * (1 - 0.85 * ease(p, 6.9, 7.4));
    (dims.material as LineBasicMaterial).opacity = 0.7 * ease(p, 6.0, 6.4) * (1 - ease(p, 6.9, 7.3));

    // The route is drawn, the pallets slide in along it, then the stacks are used on site.
    route.draw(ease(p, 5.2, 5.7));
    (route.mesh.material as MeshBasicMaterial).opacity = 0.9 * ease(p, 5.15, 5.3) * (1 - ease(p, 6.2, 6.8));
    pallets.position.lerpVectors(YARD, SITE, ease(p, 5.5, 6.2));
    pallets.visible = p > 5.4;
    const usedB = Math.floor(clamp((p - 6.5) / 0.7) * stackB.length), usedH = Math.floor(clamp((p - 6.6) / 0.6) * stackH.length);
    let n = 0;
    for (const [mesh, items] of stacks) {
      const used = mesh === palB ? usedB : mesh === palH ? usedH : 0;
      items.forEach(([x, y, z, ry], i) => {
        const t = stagger(p, 5.5, 6.1, n++, stackTotal);
        const gone = i >= items.length - used;
        place(mesh, i, x, y + (1 - t) ** 2 * 3, z, ry, 1, t > 0 && !gone ? 0.8 + 0.2 * t : 0);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    // The apron, laid out from the building during "Win As One".
    apron.forEach(([x, y, z], i) => {
      const t = stagger(p, 3.7, 4.5, i, apron.length);
      place(paving, i, x, y + (1 - t) ** 2 * 1.5, z, 0, 1, t > 0 ? 0.8 + 0.2 * t : 0);
    });
    paving.instanceMatrix.needsUpdate = true;

    // Health and safety: each icon builds as its step arrives and comes apart as it leaves.
    const hse = p >= 7.75;
    for (let i = 0; i < icons.length; i++) {
      const c = HSE0 + i, t = Math.min(ease(p, c - 0.75, c - 0.15), 1 - ease(p, c + 0.15, c + 0.75));
      icons[i].group.visible = hse && t > 0;
      if (icons[i].group.visible) { poseIcon(icons[i], t, time); icons[i].group.position.set(STAGE.x, STAGE.y, STAGE.z); }
    }

    // Camera: between the two nearest keys, eased; the subject sits opposite the copy.
    const pc = clamp(p, 0, KEYS.length - 1), i0 = Math.min(Math.floor(pc), KEYS.length - 2), f = smooth(pc - i0);
    const k0k = KEYS[i0], k1k = KEYS[i0 + 1];
    T.set(lerp(k0k.t[0], k1k.t[0], f), lerp(k0k.t[1], k1k.t[1], f), lerp(k0k.t[2], k1k.t[2], f));
    const az = lerp(k0k.az, k1k.az, f), el = lerp(k0k.el, k1k.el, f), aspect = w / h;
    const d = lerp(k0k.d, k1k.d, f) * (aspect < 1 ? 1 + (1 - aspect) * 1.8 : 1);
    if (hse) { // the icon stage: a close, level view
      const di = 7.4 * (aspect < 1 ? 1 + (1 - aspect) * 1.2 : 1);
      camera.position.set(STAGE.x, 0.2, STAGE.z + di);
      camera.lookAt(STAGE);
    } else {
      camera.position.set(T.x + d * Math.sin(az) * Math.cos(el), T.y + d * Math.sin(el), T.z + d * Math.cos(az) * Math.cos(el));
      camera.lookAt(T);
    }
    const ps = clamp(p, 0, o.sides.length - 1), si = Math.min(Math.floor(ps), o.sides.length - 2);
    const side = lerp(o.sides[si] ?? 1, o.sides[si + 1] ?? 1, smooth(ps - si));
    if (w < 900) camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    else camera.setViewOffset(w, h, -side * w * 0.2, 0, w, h);
    camera.updateProjectionMatrix();

    // The site dissolves into the icon stage (the camera cuts while the canvas is clear).
    host.style.opacity = String(p < 7.75 ? 1 - ease(p, 7.25, 7.75) : Math.min(ease(p, 7.75, 8.2), 1 - ease(p, lastStep + 0.4, lastStep + 0.9)));
  }

  update(o.progress);
  pallets.visible = true; // compile every program now, so nothing links mid-scroll
  for (const ic of icons) ic.group.visible = true;
  await studio.compile(camera);
  update(o.progress);

  return {
    /** Draws the frame for progress p. Returns true while the scene animates by itself. */
    frame(p: number, dt: number) {
      const idle = p < 0.2 || (p >= 7.75 && p < lastStep + 0.9); // the block turns; the icons sway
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
