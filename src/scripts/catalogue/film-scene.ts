// Meet BlockForge, continuous edition: "From one block to an estate", built live from catalogue
// models as a view on the page's shared stage (stage/stage.ts), so it sits in the same particle
// field and atmosphere as every other section and paints no background of its own. Seven
// products hang in dust under the Meet copy, fall and land; hollow blocks raise the first
// house's walls; timber trusses and roofing sheets go on; it is rendered and glazed; square
// pavers fill its compound and a stone-dust wall and interlock apron close it. Then a Lagos
// estate grows around it (catalogue/estate.ts): homes, paver roads with kerbs and drains, a
// hollow-block boundary wall and gatehouse, trees, lights and cars, seen from a high aerial at
// dusk. The camera travels with scroll (Catmull-Rom through key poses, damped) and ends on one
// hollow block that lifts off the house and carries into Standards while the rest dissolves
// into the page. Scroll position fully determines the scene (reversible); time only turns
// hanging blocks and drifts dust.
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CustomBlending, Euler, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OneFactor, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, Scene, ShadowMaterial,
  SRGBColorSpace, SrcAlphaFactor, Vector3, ZeroFactor, type Material, type Object3D,
} from "three";
import { STORY } from "../../content/story";
import { Batch, trim } from "./build-scene";
import { buildMesh, H, IB, L, loadTextures, materialsFor, modelFor, QS, SIZES } from "./geometry";
import { contactTexture, createFade, createRig, footprintTexture, LOOK, makeFadeable, snapShadow } from "./look";
import { buildEstate, pause, S1 } from "./estate";
type Estate = Awaited<ReturnType<typeof buildEstate>>;
const CATCH_UP = 0.3; // keep in step with build-story.ts
import { blockPose, ELEV, FOV, framing, HOVER, scaleFor, tiltFor } from "./handoff";
import type { ModelType } from "../../data/products";
import type { Stage, StageView } from "../stage/stage";
import { bus } from "../stage/bus";
import type { Quality } from "../stage/quality";

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const span = (p: number, w: readonly [number, number]) => clamp01((p - w[0]) / (w[1] - w[0]));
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
      // A hair under full size: thin joints between blocks, so a wall reads as laid blocks.
      batch.add(new Vector3(x, c * H + H / 2, z), rotY(w.axis === "x" ? 0 : Math.PI / 2), new Vector3((len / L) * 0.985, 0.975, 1), win, (c + angle) / courses, drop, false, dur);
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

/** Soft radial sprite for the dust. */
function sprite() {
  const size = 64, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.4, "rgba(255,255,255,0.5)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------- Camera path: [progress, target x, y, z, distance, elevation, azimuth] ----------
// Azimuth 0 looks from the front of the house (+z); the road runs along +x toward −z.
type Key = [number, number, number, number, number, number, number];
const T = new Vector3(10, 58, 6); // the hand-off point: one block hangs here at the end
const KEYS: Key[] = [
  [-0.12, 0, 26, 0, 120, 0.12, 0.2],  // 3D hero: the blocks, far off, over the headline
  [0.0, 0, 22, 0, 72, 0.08, 0.06],     // Meet copy over the hanging blocks
  [0.05, 0, 22, 0, 50, 0.06, -0.04],
  [0.1, 2, 21, 0, 38, 0.05, -0.2],     // in among the blocks, close enough for texture
  [0.17, 0, 5, 1, 92, 0.34, 0.12],     // they land
  [0.2, 0, 7, -3, 118, 0.4, 0.42],     // first course; the orbit starts
  [0.25, 0, 9, -3, 100, 0.22, 0.05],
  [0.3, 0, 10, -3, 84, 0.06, -0.32],   // walls up: ~42 degrees round the build, at eye level
  [0.345, 0, 14, -3, 118, 0.62, -0.3], // the roof trusses, from above
  [0.39, 0, 12, 2, 122, 0.16, -0.5],   // rendered, glazed and roofed: a home
  [0.43, 0, 8, 6, 165, 0.36, -0.62],   // its compound paved and walled
  [0.49, 30, 0, 50, 340, 0.55, -0.5],  // pull back: a neighbourhood rises around it
  [0.54, 60, 0, 110, 520, 0.72, -0.36],
  [0.59, 120, 0, S1.z0 + 18, 230, 0.26, 1.2],  // down the street as the pavers are laid
  [0.635, 250, 0, 300, 300, 0.4, 0.3],          // boundary wall, gatehouse and gate
  [0.68, -120, 12, 690, 280, 0.3, 0.5],         // out on the expressway: the Norstar truck passes
  [0.715, 330, 14, 690, 420, 0.28, -0.75],      // following it east, the bridge ahead
  [0.75, 520, 60, 560, 560, 0.36, 0.55],        // the works site: block infill under the crane
  [0.79, 150, 60, 100, 1500, 0.55, 0.35],       // terminal, hospital, towers
  [0.845, 150, 0, 120, 2700, 0.95, -0.25],      // high aerial at dusk
  [0.885, 120, 0, 80, 2800, 1.05, -0.45],
  [0.915, 20, 30, 10, 650, 0.6, -0.3],
  [0.945, T.x, T.y - 10, T.z - 6, 150, 0.32, -0.16],
  [1.0, T.x, T.y, T.z, 0, ELEV, 0],   // distance filled in from the Standards framing
];
function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export async function createStoryView(stage: Stage, o: { section: HTMLElement; track: HTMLElement; heroMode: boolean; hero?: HTMLElement | null; progress?: number; catchUp?: boolean }) {
  performance.mark("story:start");
  await loadTextures();
  performance.mark("story:textures");
  let q: Quality = stage.quality;
  const coarse = stage.coarse;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 14000);
  const world = new Group(), fade = createFade(420, 1100);
  scene.add(world);
  const rig = createRig(scene, stage.env, q, 60);
  // Everything in the street dissolves together (uFade) and its far end fades into the page.
  const own = <M extends Material>(m: M) => makeFadeable(m, fade);

  // Shadow floor (catches the key light's shadows) plus baked contact shadows.
  const floor = new Mesh(new PlaneGeometry(2400, 2400), new ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const baked = () => q.shadows === "baked";
  const decal = (tex: CanvasTexture, opacity: number) => {
    const m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity, toneMapped: false, color: 0x000000 }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = -1;
    world.add(m);
    return m;
  };

  // ---------- Materials ----------
  const fm = (t: ModelType, c?: string) => { const m = materialsFor(t, c); own(m.main); if (m.base) own(m.base); return m; };
  const wallMats = fm("concrete"), fenceMats = fm("stone"), lebaneseMats = fm("lebanese");
  const quadMats = fm("quad"), kerbMats = fm("iblock");
  const pathDark = fm("ishape", "#555a5f"), pathWarm = fm("ishape", "#b5523b");
  const roadMats = fm("ishape", "#8b8780"), roadEdge = fm("ishape", "#5b5d61");
  const beamMat = own(new MeshStandardMaterial({ color: 0xa9a7a1, roughness: 0.95, map: wallMats.main.map, bumpMap: wallMats.main.bumpMap, bumpScale: 0.8 }));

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
    const mesh = buildMesh(m, fm(b.type));
    mesh.scale.setScalar(1.6);
    world.add(mesh);
    const shadow = decal(contactTexture(), 0.5);
    return { mesh, b, shadow, r: m.radius * 1.6, half: m.halfHeight * 1.6, spin: 0.18 + (i % 3) * 0.07, phase: i * 1.3, landYaw: (i * 0.9) % Math.PI };
  });

  // ---------- Dust: a burst around the hanging blocks and a slow haze over the whole street ----------
  const dot = sprite();
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  function cloud(n: number, box: [number, number, number, number, number, number], size: number, color: number, opacity: number) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = box[0] + rnd() * (box[1] - box[0]); pos[i * 3 + 1] = box[2] + Math.pow(rnd(), 1.4) * (box[3] - box[2]); pos[i * 3 + 2] = box[4] + rnd() * (box[5] - box[4]); }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    // Light only adds (alpha untouched), like the page's particle field.
    const pts = new Points(g, new PointsMaterial({ size, map: dot, color, transparent: true, opacity, depthWrite: false, toneMapped: false,
      blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }));
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const n = (k: number) => Math.round(k * Math.max(0.35, q.particles) * (coarse ? 0.55 : 1));
  const burst = cloud(n(520), [-34, 34, 10, 40, -14, 14], 0.42, 0xe8d8b4, 0.85);
  const haze = cloud(n(900), [-300, 380, 0, 80, -80, 420], 0.8, 0xf4cd75, 0.5);

  // ---------- The house ----------
  const HC = -4, HXn = 12, HZn = 8, COURSES = 11, HX = HXn * L, HZ = HZn * L, FRONT = HC + HZ / 2;
  const houseWalls = new Batch(modelFor("concrete", 9, true).geos, [wallMats.main], true);
  walls(houseWalls, {
    cx: 0, cz: HC, nx: HXn, nz: HZn, courses: COURSES, win: STORY.walls,
    front: [{ span: [-3.9, 3.9], c: [0, 8] }, { span: [-17.6, -9.8], c: [4, 7] }, { span: [9.8, 17.6], c: [4, 7] }],
    back: [{ span: [-3.9, 3.9], c: [4, 7] }], left: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }], right: [{ span: [HC - 3.9, HC + 3.9], c: [4, 7] }],
  });
  const houseShadow = decal(footprintTexture(), 0);
  houseShadow.position.set(0, 0.04, HC);
  houseShadow.scale.set(HX * 1.35, HZ * 1.45, 1);

  // Compound: square split-face pavers spread out from the house; an interlocking path to the door.
  const quad = modelFor("quad");
  const ground = new Batch(quad.geos, [quadMats.base!, quadMats.main, quadMats.main, quadMats.main, quadMats.main], false);
  const pitch = QS.S + 0.1;
  for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) {
    const x = -8.5 * pitch + i * pitch, z = -6.5 * pitch + j * pitch;
    if (Math.abs(x) < pitch && z > FRONT) continue;
    ground.add(new Vector3(x, QS.h / 2, z), new Quaternion(), ONE(), STORY.ground, Math.hypot(x, z - HC) / 48, 1.4, true, 0.22);
  }
  const ishape = modelFor("ishape");
  const pathA = new Batch(ishape.geos, [pathDark.main], false), pathB = new Batch(ishape.geos, [pathWarm.main], false);
  for (let r = 0; r * 1.55 + FRONT + 1 < 6.5 * pitch + QS.S / 2; r++) {
    const z = FRONT + 1 + r * 1.55;
    for (const x of [-2.45, 0, 2.45]) (x === 0 ? pathB : pathA).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), [STORY.ground[0] + 0.012, STORY.ground[1]], r / 12, 3, false, 0.3);
  }

  // No slab: timber trusses and roofing sheets go straight onto the walls (catalogue/estate.ts).
  const topY = COURSES * H;

  // Boundary: a stone-dust wall with a gate, interlock kerbs along the path, an interlock apron outside.
  const fence = new Batch(modelFor("stone", 9, true).geos, [fenceMats.main], true);
  const FXn = 20, FZn = 16, FX = (FXn * L) / 2, FZ = (FZn * L) / 2;
  walls(fence, { cx: 0, cz: 0, nx: FXn, nz: FZn, courses: 3, win: STORY.fence, front: [{ span: [-4.6, 4.6], c: [0, 3] }] });
  const kerb = new Batch(modelFor("iblock").geos, [kerbMats.main, kerbMats.main], true);
  for (const x of [-4.95, 4.95]) for (let k = 0; k < 4; k++) kerb.add(new Vector3(x, IB.H / 2, FRONT + 2.6 + k * 3.8), rotY(Math.PI / 2), ONE(), [STORY.fence[1] - 0.015, STORY.fence[1]], k / 4 + (x > 0 ? 0.1 : 0), 4, false, 0.4);

  const road = new Batch(ishape.geos, [roadMats.main], false), edge = new Batch(ishape.geos, [roadEdge.main], false);
  const AP = 3, APW = AP * 1.55; // apron: three rows of interlocking pavers around the wall
  const apronOrder = (x: number, z: number) => (Math.atan2(z, x) / (Math.PI * 2) + 1.25) % 1;
  for (let x = -FX - APW + 1.225; x < FX + APW; x += 2.45) for (let r = 0; r < AP; r++) for (const side of [1, -1]) {
    const z = side * (FZ + 0.775 + r * 1.55);
    (r === AP - 1 ? edge : road).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), STORY.apron, apronOrder(x, z), 2.5, false, 0.25);
  }
  for (let z = -FZ + 1.225; z < FZ; z += 2.45) for (let r = 0; r < AP; r++) for (const side of [1, -1]) {
    const x = side * (FX + 0.775 + r * 1.55);
    (r === AP - 1 ? edge : road).add(new Vector3(x, 0.3, z), rotY(Math.PI / 2), ONE(), STORY.apron, apronOrder(x, z), 2.5, false, 0.25);
  }

  // ---------- The neighbourhood and city around it ----------
  // Built only after this view is live (see bringIn below), into a hidden group, so the first
  // scroll into the story costs no more than the hanging blocks and the first walls. They are
  // revealed once every shader they need is compiled and every buffer uploaded.
  const footprints: { m: Mesh; win: Win }[] = [];
  const later = new Group();
  later.visible = false;
  world.add(later);
  let estate: Estate | null = null;
  const anchors = { walkway: new Vector3(), infill: new Vector3(), forecourt: new Vector3(), carPark: new Vector3() };
  const truckAt = new Vector3(0, -1e4, 0);
  const estateCtx = {
    world: later, q, coarse, own,
    walls,
    mats: { wall: wallMats, lebanese: lebaneseMats, kerb: kerbMats, road: roadMats, roadDark: roadEdge, beam: beamMat },
    first: { cz: HC, HX, HZ, top: topY, front: FRONT },
    footprint(x: number, z: number, sx: number, sz: number, win: Win) {
      if (!baked()) return;
      const f = decal(footprintTexture(), 0); f.position.set(x, 0.04, z); f.scale.set(sx, sz, 1);
      footprints.push({ m: f, win });
    },
  };

  const batches = [houseWalls, ground, pathA, pathB, fence, kerb, road, edge];
  batches.forEach((b) => b.mount(world, 0.07));

  // ---------- The hand-off block: lifts off the roof and becomes Standards' first block ----------
  const handModel = modelFor("concrete", 9);
  const handMats = materialsFor("concrete"); // not part of the street: it never dissolves
  const handMesh = buildMesh(handModel, handMats);
  const hTilt = new Group(), hSpin = new Group();
  const [htx, htz] = tiltFor("concrete");
  hSpin.scale.setScalar(scaleFor(handModel.radius));
  hSpin.add(handMesh);
  hTilt.add(hSpin);
  scene.add(hTilt);
  // Its own shadow floor, HOVER below it, as in Standards.
  const handFloor = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0 }));
  handFloor.rotation.x = -Math.PI / 2;
  handFloor.position.set(T.x, T.y + 0.2 - HOVER, T.z);
  handFloor.receiveShadow = true;
  scene.add(handFloor);
  const handContact = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, opacity: 0, toneMapped: false, color: 0x000000 }));
  handContact.rotation.x = -Math.PI / 2;
  handContact.position.set(T.x, handFloor.position.y + 0.01, T.z);
  handContact.scale.setScalar(9 * 0.55);
  scene.add(handContact);
  // Above the first house's ridge (the sheet roof in estate.ts: 9 rise, 3 overhang, on the walls).
  const roofStart = new Vector3(4, topY + 0.3 - 3 * (9 / ((HZ + 0.8) / 2 + 3)) + 9 + 2.5, HC + 2);

  performance.mark("story:built");
  // Far shots below the high tier: the key light's shadow box covers only a patch around the
  // target, yet every caster would still go through the shadow pass. Switch casting off there,
  // after the shadows have faded out (520–680, centred on the old 600 cut): switched off at
  // once, every shadow on the bridge beat vanished in one frame.
  const casters: Object3D[] = [];
  const collectCasters = () => { casters.length = 0; world.traverse((ob) => { if ((ob as Mesh).isMesh && ob.castShadow) casters.push(ob); }); };
  collectCasters();
  let castersOn = true;
  const shadowsFor = (dist: number) => {
    const k = q.tier === "high" ? 1 : 1 - smooth((dist - 520) / 160);
    rig.key.shadow.intensity = k;
    const on = k > 0;
    if (on !== castersOn) { castersOn = on; casters.forEach((ob) => (ob.castShadow = on)); }
  };
  // The key light's shadow box steps through sizes 25% apart (with a margin before stepping
  // down) instead of resizing every few frames: each resize re-samples every shadow, and
  // shadows at wall bases on the grass flicked on and off while the camera pulled in or out.
  // Rung 0 is the Standards size (9), so the hand-off frame is unchanged.
  const RUNG = 1.25, rung = (n: number) => Math.min(260, 9 * RUNG ** n);
  let shadowRung = 0;
  const shadowSpan = (need: number, handoff: boolean) => {
    if (handoff) shadowRung = 0;
    while (rung(shadowRung) < need && rung(shadowRung) < 260) shadowRung++;
    while (shadowRung > 0 && need < rung(shadowRung - 1) / 1.08) shadowRung--;
    return rung(shadowRung);
  };

  // Does the view fill the screen? Rays through the four corners must all land on opaque ground
  // or lagoon (inside the feathered radius and the land/water extent), with nothing dissolving.
  const ray = new Vector3();
  function coversScreen() {
    if (!estate || fade.fade.value < 0.999 || !world.visible) return false;
    const R = estate.opaqueRadius();
    camera.updateMatrixWorld();
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      if (ray.y > -0.02) return false;
      const t = -camera.position.y / ray.y, px = camera.position.x + ray.x * t, pz = camera.position.z + ray.z * t;
      if (Math.hypot(px, pz) > R || px < -1550 || px > 1750 || pz < -1150 || pz > 2650) return false;
    }
    return true;
  }

  // ---------- Product labels: catalogue names pinned to what they built (live view only) ----------
  const A = anchors;
  const TAGS: { text: string; at: Vector3; win: Win }[] = [
    { text: "Concrete hollow blocks · 9 inch", at: new Vector3(14, 13, FRONT), win: [0.205, 0.3] },
    { text: "Stone-dust hollow blocks", at: new Vector3(-28, 4, FZ), win: [0.41, 0.455] },
    { text: "Square pavers", at: new Vector3(24, 0.8, 18), win: [0.41, 0.455] },
    { text: "I-shape pavers", at: new Vector3(-20, 0.8, S1.z0 + 20), win: [0.565, 0.62] },
    { text: "Interlock blocks · kerbs", at: new Vector3(30, 1.4, S1.z0 - 0.6), win: [0.575, 0.62] },
    { text: "Concrete hollow blocks", at: new Vector3(200, 14, 339.6), win: [0.615, 0.66] },
    { text: "I-shape paver walkways", at: A.walkway, win: [0.67, 0.71] },
    { text: "Hollow blocks on delivery", at: truckAt, win: [0.665, 0.76] },
    { text: "Lebanese hollow blocks · walls", at: A.infill, win: [0.735, 0.785] },
    { text: "I-shape pavers · forecourt", at: A.forecourt, win: [0.78, 0.815] },
    { text: "I-shape pavers · car park", at: A.carPark, win: [0.78, 0.815] },
  ];
  const capture = document.documentElement.hasAttribute("data-capture");
  const tagLayer = capture ? null : document.createElement("div");
  const tagEls: HTMLElement[] = [];
  if (tagLayer) {
    tagLayer.className = "story-tags";
    tagLayer.setAttribute("aria-hidden", "true");
    for (const t of TAGS) { const el = document.createElement("div"); el.className = "story-tag"; el.innerHTML = `<i></i><span></span>`; el.querySelector("span")!.textContent = t.text; tagLayer.append(el); tagEls.push(el); }
    o.section.querySelector(".story-stage")?.prepend(tagLayer);
  }
  const proj = new Vector3();
  function placeTags(p: number) {
    if (!tagLayer) return;
    camera.updateMatrixWorld();
    let count = 0;
    TAGS.forEach((t, i) => {
      const el = tagEls[i], k = span(p, t.win), a = smooth(k / 0.2) * (1 - smooth((k - 0.8) / 0.2));
      let show = a > 0.01 && reveal > 0.5 && (aspect >= 1 || count === 0); // phones: one label at a time
      if (show) {
        proj.copy(t.at).project(camera);
        const x = (proj.x * 0.5 + 0.5) * w, y = (0.5 - proj.y * 0.5) * h;
        show = proj.z < 1 && x > 24 && x < w - 24 && y > 60 && y < h * (aspect < 1 ? 0.55 : 0.8);
        if (show) { el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; count++; }
      }
      el.style.opacity = show ? String(a) : "0";
    });
  }

  // ---------- Camera ----------
  const KEY0 = new Color(LOOK.key.color), KEY_DUSK = new Color(0xffa45c), RIM0 = new Color(LOOK.rim.color), RIM_DUSK = new Color(0x7d96ff);
  const SKY0 = new Color(LOOK.hemi.sky), SKY_DUSK = new Color(0x7c86b8);
  const dusk = (p: number) => smooth(span(p, STORY.dusk)) * (1 - smooth(span(p, STORY.undusk)));
  let w = 1, h = 1, aspect = 1;
  const target = new Vector3(), camPos = new Vector3(), lookAt = new Vector3(), tmpPos = new Vector3();
  let camReady = false;
  function keyAt(p: number) {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = clamp01((p - a[0]) / (b[0] - a[0]));
    const k0 = KEYS[Math.max(0, i - 1)], k3 = KEYS[Math.min(KEYS.length - 1, i + 2)];
    const v = (j: number) => catmull(k0[j], a[j], b[j], k3[j], t);
    return { tx: v(1), ty: v(2), tz: v(3), dist: v(4), el: v(5), az: v(6) };
  }
  function placeCamera(p: number, dt: number) {
    const f = framing(w, h);
    // The last key's distance is the Standards framing, so the hand-off frame matches exactly.
    KEYS[KEYS.length - 1][4] = f.dist * Math.hypot(1, ELEV);
    KEYS[KEYS.length - 1][5] = Math.atan(ELEV);
    const k = keyAt(p);
    let dist = k.dist;
    const endBlend = smooth((p - 0.9) / 0.1); // portrait widening eases out into the Standards framing
    if (aspect < 1) dist /= Math.pow(aspect, 0.9 * (1 - endBlend));
    target.set(k.tx, k.ty, k.tz);
    tmpPos.set(target.x + dist * Math.cos(k.el) * Math.sin(k.az), target.y + dist * Math.sin(k.el), target.z + dist * Math.cos(k.el) * Math.cos(k.az));
    // Damped follow: never a jerk, even when a scroll wheel steps the progress.
    const s = camReady && dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
    if (p >= 0.999) { camPos.copy(tmpPos); lookAt.copy(target); }
    else { camPos.lerp(tmpPos, s); lookAt.lerp(target, s); }
    camReady = true;
    camera.position.copy(camPos);
    camera.lookAt(lookAt);
    // Wide: the scene sits right of centre (copy on the left). Portrait: it sits high (copy below).
    // Toward the end it eases into the Standards offset. While the section slides in, the
    // scene slides with it.
    const meetShift = 1 - smooth((p - 0.04) / 0.1);
    let ox = 0, oy = 0;
    if (aspect > 1.1) ox = -w * (0.13 + 0.07 * meetShift); else oy = h * (0.12 - 0.3 * meetShift);
    ox += (f.offset[0] - ox) * endBlend; oy += (f.offset[1] - oy) * endBlend;
    // Near plane follows the camera's distance: with a fixed 0.5 the aerial and city shots had too
    // little depth precision, and close surfaces (lawn on yard, deck on pier, shadow floor on
    // grass) z-fought as the camera moved. Up close it stays 0.5. (setViewOffset applies it.)
    camera.near = Math.min(60, Math.max(0.5, (dist - 100) * 0.025));
    camera.setViewOffset(w, h, ox, oy - slide, w, h);
    shadowsFor(dist);
    bus.covered = coversScreen();
    // Key light's shadow box follows what the camera looks at.
    const sp = shadowSpan(p > 0.99 ? 9 : Math.min(260, Math.max(9, dist * 0.55)), p > 0.99); // Standards uses 9
    rig.aim(target.x, Math.min(target.y, p > 0.9 ? target.y : 0), target.z, sp);
    // Dusk (story only): a warm, low key with longer shadows, a cooler sky; eases back to the
    // approved look for the hand-off, so the block matches Standards exactly.
    const d = dusk(p);
    if (d > 0) {
      const [kx, ky, kz] = LOOK.key.dir, dd = sp * 3;
      tmpPos.set(kx + (0.86 - kx) * d, ky + (0.24 - ky) * d, kz + (0.42 - kz) * d).normalize().multiplyScalar(dd * Math.hypot(kx, ky, kz));
      rig.key.position.copy(rig.key.target.position).add(tmpPos);
    }
    rig.key.color.copy(KEY0).lerp(KEY_DUSK, d);
    rig.key.intensity = LOOK.key.intensity * (1 - 0.3 * d);
    rig.rim.color.copy(RIM0).lerp(RIM_DUSK, d);
    rig.rim.intensity = LOOK.rim.intensity * (1 - 0.25 * d);
    if (p <= 0.99) snapShadow(rig.key); // no crawling shadow edges as the box follows the camera; the hand-off matches Standards exactly
    rig.hemi.color.copy(SKY0).lerp(SKY_DUSK, d);
    rig.hemi.intensity = LOOK.hemi.intensity * (1 + 0.3 * d);
    scene.environmentIntensity = LOOK.env * (1 - 0.4 * d);
    estate?.dusk(d, fade.fade.value);
    // Distance fade follows the camera so the far street always meets the page.
    fade.range.value.set(Math.max(560, dist * 1.6), Math.max(1150, dist * 3.4));
  }

  // ---------- Hanging blocks: turn in the air, fall, bounce, then give way to the walls ----------
  const q0 = new Quaternion(), q1 = new Quaternion(), e = new Euler();
  function placeBlocks(p: number, time: number) {
    const [f0, f1] = STORY.fall, [v0, v1] = STORY.vanish;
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
      // Contact shadow: tighter and darker as the block nears the ground.
      const hgt = Math.max(0, y - bk.half);
      bk.shadow.position.set(x, 0.03, z);
      bk.shadow.scale.setScalar(bk.r * 2.2 * (1 + hgt * 0.05));
      (bk.shadow.material as MeshBasicMaterial).opacity = (baked() ? 0.62 : 0.4) * (1 - clamp01(hgt / 34)) * (1 - gone);
      bk.shadow.visible = gone < 1;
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
  }

  function placeHandoff(p: number, time: number) {
    const k = smooth(span(p, STORY.handoff));
    hTilt.visible = p > STORY.handoff[0];
    const pose = blockPose(0, 0.25, time); // Standards block 0 as it hangs before its first beat
    // Path: up off the roof in an arc, turning; lands on the exact Standards pose.
    const arc = Math.sin(k * Math.PI) * 6;
    hTilt.position.set(roofStart.x + (T.x - roofStart.x) * k, roofStart.y + (T.y + 0.2 + (pose.y - HOVER) - roofStart.y) * k + arc, roofStart.z + (T.z - roofStart.z) * k);
    const tumble = (1 - k) * 2.4;
    hTilt.rotation.set(htx * k + tumble * 0.4, 0, htz * k + tumble * 0.2);
    hSpin.rotation.y = pose.turn + tumble * 1.3;
    const end = smooth((p - 0.95) / 0.05);
    (handFloor.material as ShadowMaterial).opacity = 0.26 * end;
    handFloor.visible = end > 0.004;
    (handContact.material as MeshBasicMaterial).opacity = (baked() ? 0.55 : 0.32) * end * (1 - Math.abs(pose.y - HOVER) / 4.5);
    handMesh.traverse((m) => { if ((m as Mesh).isMesh) (m as Mesh).castShadow = end > 0.01 || !baked(); });
  }

  let raw = 0, cur = -1, slide = 0, time0 = 0, reveal = 0, shown = false, lastP = -2, lastT = -1;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render(p: number, time: number, dt: number) {
    placeBlocks(p, time);
    batches.forEach((b) => b.update(Math.max(0, p)));
    if (estate) { estate.update(Math.max(0, p)); truckAt.copy(estate.truck); }
    // Once rendered and roofed, the first house's block walls are hidden: skip drawing them.
    const covered = p > STORY.roof[1] + 0.005;
    for (const b of [houseWalls]) b.meshes.forEach((m) => (m.visible = !covered && m.count > 0));
    placeHandoff(p, time);
    // The street dissolves into the page as the camera settles on the one block.
    fade.fade.value = 1 - smooth(span(p, STORY.dissolve));
    world.visible = haze.visible = fade.fade.value > 0.002;
    // The open shadow floor gives way to the estate's own ground (no dusk shadows on the page).
    (floor.material as ShadowMaterial).opacity = 0.3 * fade.fade.value * smooth((p - STORY.fall[0]) / 0.06) * (1 - smooth(span(p, [STORY.ground[0], STORY.homes[0]])));
    floor.visible = (floor.material as ShadowMaterial).opacity > 0.001; // full-screen: not drawn when empty
    (haze.material as PointsMaterial).opacity = 0.5 * fade.fade.value;
    const wk = span(p, STORY.walls);
    (houseShadow.material as MeshBasicMaterial).opacity = (baked() ? 0.5 : 0.28) * smooth(wk * 2) * fade.fade.value;
    footprints.forEach(({ m, win }) => ((m.material as MeshBasicMaterial).opacity = (baked() ? 0.5 : 0.28) * smooth(span(p, win) * 2) * fade.fade.value));
    placeCamera(p, dt);
    placeTags(p);
  }

  const view: StageView = {
    name: "story", scene, camera,
    presence() {
      const r = o.track.getBoundingClientRect();
      const near = o.heroMode ? r.bottom > 0 : r.top < innerHeight;
      // Done once the track has scrolled past and the eased progress has caught up; Standards
      // (presence 2) then takes the screen with its first block where this view left it.
      stage.flags.storyDone = (r.bottom < innerHeight - 0.5 && cur >= 0.999) || r.bottom <= 0;
      const on = near && r.bottom > 0;
      if (!on) bus.covered = false; // off screen: the layers behind are visible again
      return on ? 1 : 0;
    },
    frame(dt, time) {
      const r = o.track.getBoundingClientRect();
      slide = o.heroMode ? 0 : Math.max(0, r.top);
      // Progress: raw from ScrollTrigger; eased so wheel steps glide. A big jump snaps.
      let target = raw;
      if (o.heroMode && raw <= 0 && o.hero) target = KEYS[0][0] * (1 - clamp01(-o.hero.getBoundingClientRect().top / Math.max(1, o.hero.offsetHeight) * 1.0)); // −0.12 → 0 as the hero scrolls away
      // A jump (anchor, scroll restore, scrollbar drag) seeks: no slow glide through states in between.
      if (catchUp && (target < cur || Math.abs(target - cur) < 0.004)) catchUp = false;
      if (catchUp) cur += Math.max(0.0005, (target - cur) * (1 - Math.exp(-dt * 2.2))); // plays forward from the still
      else if (cur < -0.5 || Math.abs(target - cur) > 0.08) { cur = target; camReady = false; }
      else cur += (target - cur) * (1 - Math.exp(-dt * 6));
      if (Math.abs(target - cur) < 0.00005) cur = target;
      const alive = cur < STORY.fall[1] || cur > STORY.handoff[0];
      if (alive && !reduced.matches) time0 = time;
      const changed = cur !== lastP || time0 !== lastT || slide !== 0;
      if (changed) { render(cur, time0, dt); lastP = cur; lastT = time0; }
      if (shown && reveal < 1) { reveal = Math.min(1, reveal + dt / 0.8); return true; }
      return changed;
    },
    opacity: () => smooth(reveal),
    resize(W, Hh) { w = W; h = Hh; aspect = W / Hh; camera.aspect = aspect; camera.updateProjectionMatrix(); lastP = -2; },
    attractor() {
      // Dust gathers round the hanging blocks, then lets go as they fall.
      const g = 1 - smooth(span(cur, [STORY.fall[0] - 0.02, STORY.fall[1]]));
      if (g <= 0.001) return null;
      const c = new Vector3(0, 22, 0).project(camera);
      return { x: (c.x * 0.5 + 0.5) * w, y: (0.5 - c.y * 0.5) * h, r: Math.min(w, h) * 0.36, strength: g * 0.9 };
    },
    onShown() { shown = true; o.section.dataset.live = "true"; },
    setQuality(next) { q = next; rig.setShadows(next); lastP = -2; },
  };

  // Link every program before the first visible frame: everything is made visible for the
  // compile (batches that have not started yet included), so landing anywhere in the story
  // never compiles on screen. Then the first frame is drawn at the progress the page is at.
  render(0.5, 0, 0);
  const hidden: Object3D[] = [], counts: [InstancedMesh, number][] = [];
  scene.traverse((ob: Object3D) => {
    if (!ob.visible) { hidden.push(ob); ob.visible = true; }
    if ((ob as InstancedMesh).isInstancedMesh) { const im = ob as InstancedMesh; counts.push([im, im.count]); im.count = Math.max(1, im.count); }
    const mat = (ob as Mesh).material as MeshStandardMaterial | undefined;
    for (const t of [mat?.map, mat?.bumpMap, mat?.roughnessMap]) if (t) stage.renderer.initTexture(t);
  });
  performance.mark("story:compile");
  // In slices, a few objects at a time, handing the main thread back between them (this runs
  // while the visitor scrolls). Each slice: compile its programs, then upload its buffers with
  // one draw to the canvas through an empty scissor (the same shader variants as live frames,
  // nothing written; a render-target draw would need other variants and compile them all at
  // once). The city's large buffers would otherwise upload on their first frame on screen.
  {
    const r = stage.renderer, parts = world.children.slice(), SLICE = 6;
    const upload = () => {
      const prev = r.getRenderTarget();
      r.setRenderTarget(null); r.setScissor(0, 0, 0, 0); r.setScissorTest(true);
      r.render(scene, camera);
      r.setScissorTest(false); r.setRenderTarget(prev);
    };
    world.visible = false; // the rest of the scene (hand-off block, lights, dust) first
    await stage.compile(scene, camera); upload(); await pause();
    world.visible = true;
    for (let i = 0; i < parts.length; i += SLICE) {
      parts.forEach((ob, j) => (ob.visible = j >= i && j < i + SLICE));
      await stage.compile(scene, camera);
      upload();
      await pause();
    }
    parts.forEach((ob) => (ob.visible = true));
    r.shadowMap.needsUpdate = true;
  }
  performance.mark("story:compiled");
  hidden.forEach((ob) => (ob.visible = false));
  counts.forEach(([im, c]) => (im.count = c));
  const startP = clamp01(o.progress ?? 0);
  // Going live in the opening beats (scrolling in before the 3D was ready): start from the still
  // that stood in (the hanging blocks) and play forward to the scroll position, rather than
  // jumping there. Landing further in (reload, link) still seeks straight to the position.
  let catchUp = !!o.catchUp && startP > 0.005 && startP < CATCH_UP;
  raw = startP;
  cur = catchUp ? 0 : startP;
  camReady = false;
  render(cur, 0, 0);
  lastP = cur;

  /** Compiles and uploads a hidden group's objects a few at a time, off screen: each slice is
   *  moved into a scratch scene lit by copies of this view's lights (so the shader variants are
   *  exactly the ones live frames use), compiled, drawn once through an empty scissor (buffers
   *  and textures uploaded, nothing written) and moved back. Live frames never meet a program
   *  or buffer that is not ready. */
  async function bringIn(group: Group) {
    const r = stage.renderer, tmp = new Scene(), SLICE = 4;
    tmp.environment = scene.environment;
    tmp.environmentIntensity = scene.environmentIntensity;
    const lights = [rig.hemi.clone(), rig.key.clone(), rig.rim.clone()];
    tmp.add(...lights);
    const items = group.children.slice();
    for (let i = 0; i < items.length; i += SLICE) {
      const slice = items.slice(i, i + SLICE), shown: Object3D[] = [], counts: [InstancedMesh, number][] = [];
      for (const ob of slice) {
        ob.traverse((o: Object3D) => {
          if (!o.visible) { shown.push(o); o.visible = true; }
          if ((o as InstancedMesh).isInstancedMesh) { const im = o as InstancedMesh; counts.push([im, im.count]); im.count = Math.max(1, im.count); }
          const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
          for (const t of [mat?.map, mat?.bumpMap, mat?.roughnessMap, mat?.emissiveMap]) if (t) r.initTexture(t);
        });
        tmp.add(ob);
      }
      await stage.compile(tmp, camera);
      const prev = r.getRenderTarget();
      r.setRenderTarget(null); r.setScissor(0, 0, 0, 0); r.setScissorTest(true);
      r.render(tmp, camera);
      r.setScissorTest(false); r.setRenderTarget(prev);
      shown.forEach((o) => (o.visible = false));
      counts.forEach(([im, c]) => (im.count = c));
      for (const ob of slice) group.add(ob);
      await pause();
    }
    for (const l of lights) (l as { shadow?: { map?: { dispose(): void } | null } }).shadow?.map?.dispose();
    r.shadowMap.needsUpdate = true;
  }
  async function loadEstate() {
    performance.mark("estate:start");
    const e = await buildEstate(estateCtx);
    performance.mark("estate:built");
    for (const k of ["walkway", "infill", "forecourt", "carPark"] as const) anchors[k].copy(e.anchors[k]); // the labels hold these vectors
    await bringIn(later);
    e.update(Math.max(0, cur));
    estate = e;
    later.visible = true;
    collectCasters();
    if (!castersOn) casters.forEach((ob) => (ob.castShadow = false));
    lastP = -2;
    performance.mark("estate:live");
  }
  // Scrolling in from the top: live at once (the first house is all the opening beats need), the
  // neighbourhood and city follow in the background. Landing past the first house (reload, link,
  // scroll restore): build them first, so the first live frame is already the right scene.
  const estateDone = (startP > STORY.trusses[0] - 0.04 ? loadEstate() : null);
  if (estateDone) await estateDone;
  performance.mark("story:added");
  stage.add(view);
  if (!estateDone) void loadEstate().catch((err) => console.warn("Story: the neighbourhood and city could not be built.", err));
  /** Dev aid: one full render at progress p (time, draw calls, triangles). */
  function profile(p: number) { const t = performance.now(); render(p, time0, 0); stage.renderer.render(scene, camera); stage.renderer.getContext().finish(); return { ms: performance.now() - t, calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles }; }
  // Checks only (?debug, capture mode): the view's progress, and the scene alone read back.
  if (/[?&]debug(&|$)/.test(location.search) || document.documentElement.hasAttribute("data-capture")) {
    (window as unknown as { __story: unknown }).__story = {
      state: () => ({ raw, cur, reveal, shown }),
      renderer: stage.renderer,
      snapshot: () => stage.snapshot(),
      /** Still capture: the scene alone at progress p, fully revealed, camera settled. */
      still(p: number) { raw = cur = clamp01(p); camReady = false; reveal = 1; lastP = -2; render(cur, time0, 0); return stage.snapshot(); },
      profile,
      /** Triangles per drawn object at progress p (largest first). */
      breakdown(p: number) {
        render(p, time0, 0);
        const rows: [string, number][] = [];
        scene.traverse((ob: Object3D) => {
          const m = ob as Mesh;
          if (!m.isMesh || !m.visible || !m.geometry) return;
          for (let a = ob.parent; a; a = a.parent) if (!a.visible) return;
          const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, c = (m as unknown as InstancedMesh).isInstancedMesh ? (m as unknown as InstancedMesh).count : 1;
          rows.push([`${ob.type}:${g.attributes.position.count}v:${(m.material as Material).type}:${m.castShadow ? "cast" : ""}`, Math.round(n * c)]);
        });
        return rows.sort((x, y) => y[1] - x[1]).slice(0, 18);
      },
    };
  }
  return { view, setProgress(p: number) { raw = clamp01(p); }, progress: () => Math.max(0, cur), profile };
}
