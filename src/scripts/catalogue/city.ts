// The city beyond the neighbourhood (continuous edition, Stage B): the story ends on a city at
// work, not only on housing. Out of the estate gate an expressway (asphalt, I-shape paver
// walkways) runs past a transport terminal with buses on a paved forecourt, a hospital with a
// paved car park, glass towers to the north, and a works site where a tower's concrete frame is
// being infilled with Lebanese hollow-block walls under a tower crane. A cable-stayed bridge crosses the
// lagoon. A Norstar BlockForge truck carries pallets of hollow blocks from the gate to the site.
//
// Cost: everything static goes into the estate's merged buffers (no extra draw calls) and rises
// from the same progress uniform; the tower facades share one curtain-wall material; the block
// infill is one instanced batch; the truck is one small group moved per frame. Counts follow the
// quality tier.
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  Quaternion, SRGBColorSpace, Vector3, type Material, type Texture,
} from "three";
import { STORY } from "../../content/story";
import { Batch } from "./build-scene";
import { H, L, SIZES, modelFor, type ProductMaterials } from "./geometry";
import { AV, Builder, canvas, growPatch, pause, RW, spreadPatch, tex, WALL, type Grow, type Win } from "./estate";
import type { Quality } from "../stage/quality";

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const span = (p: number, w: Win) => clamp01((p - w[0]) / (w[1] - w[0]));
const rotY = (a: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a);
const ONE = () => new Vector3(1, 1, 1);
const BW = SIZES[9];

// ---------- Plan (computed on use: estate.ts and this module import each other) ----------
function plan() {
  const EXP = { n0: WALL.z1 + 300, x0: -1400, x1: 1600 };          // expressway, north edge on the avenue's end
  const CW = 30, MED = 6;                                          // carriageway and median widths
  const EXP_S = EXP.n0 + CW + MED + CW;                            // south edge
  const SHORE = EXP_S + 50;
  const SITE = { x: 500, z: 480, half: 60, floors: 14, storey: 30 }; // tower going up
  const CRANE = { x: 405, z: 470, h: 540, jib: 300 };
  const BRIDGE_X = 660;
  const GATE_X = [430, 466] as const;                              // works-site entrance off the expressway
  const TERMINAL = { x: -600, z: 200 };
  const HOSPITAL = { x: 600, z: 120 };
  /** The truck's route (x, z): east along the expressway, then in through the site gate. */
  const ROUTE: [number, number][] = [[-520, EXP_S - CW / 2], [430, EXP_S - CW / 2], [448, EXP.n0 + 6], [448, EXP.n0 - 18], [448, SITE.z + SITE.half + 50]];
  return { EXP, CW, MED, EXP_S, SHORE, SITE, CRANE, BRIDGE_X, GATE_X, TERMINAL, HOSPITAL, ROUTE };
}

export interface CityKit {
  q: Quality;
  own: <M extends Material>(m: M) => M;
  world: Group;
  uP: { value: number };
  uR: { value: number };
  rnd: () => number;
  tierScale: number;
  b: { ground: Builder };
  /** The estate's materials: the city has its own buffers (drawn only from the city beat on). */
  mats: { plaster: Material; roof: Material; trim: Material; lit: Material; dark: Material; road: Material };
  batches: { cars: Batch; trees: Batch; palms: Batch; site: Batch; lamps: Batch };
  lamp: (x: number, z: number, angle: number, order: number, win: Win, y?: number) => void;
  blockMat: MeshStandardMaterial;
  /** Lebanese hollow blocks: the tower's infill walls. */
  wallBlockMat: MeshStandardMaterial;
  carColours: Color[];
  /** Adds the depth material that keeps shadows in step with the rise. */
  mount: (b: Builder, m: Material, cast?: boolean, receive?: boolean) => Mesh | undefined;
  wallMats: ProductMaterials;
}

/** Navy panel with the Norstar logo and name, for the truck and the site hoarding. */
function livery() {
  const [c, g] = canvas(1024, 256);
  const paint = (logo?: HTMLImageElement) => {
    g.fillStyle = "#0b1f45"; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = "#F4CD75"; g.fillRect(0, 236, 1024, 20);
    if (logo) g.drawImage(logo, 28, 22, 236, 192);
    g.fillStyle = "#F4CD75"; g.font = "700 118px Manrope, Inter, sans-serif"; g.textBaseline = "alphabetic";
    g.fillText("NORSTAR", 290, 140);
    g.fillStyle = "#e9edf5"; g.font = "600 58px Manrope, Inter, sans-serif";
    g.fillText("B L O C K F O R G E", 294, 210);
  };
  paint();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  const img = new Image();
  img.onload = () => { paint(img); t.needsUpdate = true; };
  img.src = "/images/norstar-logo-dark.svg";
  void document.fonts?.ready.then(() => { paint(img.complete && img.naturalWidth ? img : undefined); t.needsUpdate = true; });
  return t;
}

/** Curtain wall: 8 bays × 8 floors per tile; the emissive map lights some offices at dusk. */
function curtain() {
  const N = 256, cell = 32;
  const [c, g] = canvas(N, N), [e, ge] = canvas(N, N);
  ge.fillStyle = "#000"; ge.fillRect(0, 0, N, N);
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const x = i * cell, y = j * cell, k = rnd();
    g.fillStyle = `rgb(${38 + k * 18},${66 + k * 22},${92 + k * 24})`; g.fillRect(x, y, cell, cell);
    g.fillStyle = "#68747e"; g.fillRect(x, y + cell - 7, cell, 7);          // spandrel
    g.fillStyle = "#b9c3ca"; g.fillRect(x, y, 2, cell); g.fillRect(x, y + cell - 8, cell, 1.5); // mullion, transom
    if (rnd() < 0.27) { ge.fillStyle = rnd() < 0.7 ? "#ffcf8a" : "#e8f0ff"; ge.fillRect(x + 3, y + 2, cell - 4, cell - 10); }
  }
  return { map: tex(c, true), emissive: tex(e, true) };
}
/** Asphalt with three lanes: edge lines and dashed lane lines (u along 40 units, v across one carriageway). */
function asphalt() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = "#34363a"; g.fillRect(0, 0, 256, 256);
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},0.07)`; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
  g.fillStyle = "#d8d6cf";
  g.fillRect(0, 6, 256, 4); g.fillRect(0, 246, 256, 4);
  for (const y of [88, 170]) g.fillRect(0, y, 90, 4);
  return tex(c, true);
}

export async function buildCity(k: CityKit) {
  const { EXP, CW, MED, EXP_S, SHORE, SITE, CRANE, BRIDGE_X, GATE_X, TERMINAL, HOSPITAL, ROUTE } = plan();
  const { q, own, world, uP, rnd, tierScale, b } = k;
  const { ground } = b;
  const plaster = new Builder(7), roof = new Builder(1), trim = new Builder(7), lit = new Builder(7), dark = new Builder(7), roads = new Builder(1, true);
  const C = STORY.city, cs = C[1] - C[0];
  const at = (f0: number, f1: number): Win => [C[0] + cs * f0, C[0] + cs * f1];
  const setGrow = (g: Grow) => [plaster, roof, trim, lit, dark].forEach((x) => (x.grow = g));
  const place = (x: number, z: number, r = 0) => [plaster, roof, trim, lit, dark].forEach((x2) => x2.place(x, z, r));
  const tiers = <T,>(hi: T, med: T, lo: T) => (q.tier === "high" ? hi : q.tier === "medium" ? med : lo);

  // ---------- Land and lagoon ----------
  ground.col = new Color("#35352f");
  ground.place(0, 0, 0); ground.grow = [-2, -1, 0, 0];
  ground.box(100, -0.4, (-1200 + SHORE) / 2, 3400, 0.5, SHORE + 1200);
  const water = new Builder(9);
  water.col = new Color("#0d3443");
  water.box(100, -2.2, SHORE + 900, 3600, 0.4, 1800);
  const waterMat = spreadPatch(own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 })), k.uR);

  await pause();
  // ---------- Expressway: two asphalt carriageways, a median, I-shape paver walkways ----------
  const asp = new Builder(1, true);
  const aspMat = own(new MeshStandardMaterial({ map: asphalt(), roughness: 0.82 }));
  const layOn = (m: MeshStandardMaterial) => {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prev?.call(m, s, r);
      s.uniforms.uP = uP;
      s.vertexShader = s.vertexShader.replace("void main() {", "attribute vec3 aLay;\nuniform float uP;\nvarying float vLay;\nvoid main() {\nvLay = aLay.z - clamp((uP - aLay.x) / max(1e-5, aLay.y - aLay.x), 0.0, 1.0);");
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vLay;\nvoid main() {\nif (vLay > 0.0) discard;");
    };
    const key = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => key() + "|lay";
  };
  layOn(aspMat);
  /** Strip from `a` to `b` along its axis, across c0–c1, laid over `win`; y0/y1 for ramps. */
  const strip = (B: Builder, axis: "x" | "z", a: number, b2: number, c0: number, c1: number, win: Win, uvAlong: number, uvAcross: number, y0 = 0.62, y1 = y0) => {
    B.lay = [win[0], win[1], 0];
    const P = (al: number, cr: number, y: number) => (axis === "x" ? [al, y, cr] : [cr, y, al]);
    B.quad(P(a, c0, y0), P(b2, c0, y1), P(b2, c1, y1), P(a, c1, y0), [a / uvAlong, 0], [b2 / uvAlong, 0], [b2 / uvAlong, (c1 - c0) / uvAcross], [a / uvAlong, (c1 - c0) / uvAcross], [0, 1, 1, 0]);
  };
  const ROAD_WIN = at(0, 0.3);
  // Laid outward from the avenue in both directions.
  for (const [a, b2] of [[AV.x0 + RW / 2, EXP.x0], [AV.x0 + RW / 2, EXP.x1]] as const) {
    strip(asp, "x", a, b2, EXP.n0, EXP.n0 + CW, ROAD_WIN, 40, CW);
    strip(asp, "x", a, b2, EXP.n0 + CW + MED, EXP_S, ROAD_WIN, 40, CW);
  }
  // Walkways (real catalogue pattern), with gaps for the junctions.
  const walk: [number, number][] = [[EXP.x0, -575], [-545, AV.x0], [AV.x1, GATE_X[0]], [GATE_X[1], 690], [720, EXP.x1]];
  for (const [a, b2] of walk) strip(roads, "x", a, b2, EXP.n0 - 9, EXP.n0, at(0.05, 0.35), 2.45 * 8, RW);
  for (const [a, b2] of [[EXP.x0, BRIDGE_X - 32], [BRIDGE_X + 32, EXP.x1]] as const) strip(roads, "x", a, b2, EXP_S, EXP_S + 9, at(0.05, 0.35), 2.45 * 8, RW);
  // Median: a low concrete divider with palms.
  setGrow([ROAD_WIN[0], ROAD_WIN[1], 0, 0]); place(0, 0);
  plaster.col = new Color("#9b9890");
  const gap = [GATE_X[0] - 30, GATE_X[1] + 30]; // the truck crosses to the works site here
  plaster.box((EXP.x0 + gap[0]) / 2, 0.9, EXP.n0 + CW + MED / 2, gap[0] - EXP.x0, 1.8, MED);
  plaster.box((gap[1] + EXP.x1) / 2, 0.9, EXP.n0 + CW + MED / 2, EXP.x1 - gap[1], 1.8, MED);
  for (let x = EXP.x0 + 60; x < EXP.x1; x += 120 / tierScale) if (x < gap[0] - 10 || x > gap[1] + 10) k.batches.palms.add(new Vector3(x, 1.8, EXP.n0 + CW + MED / 2), rotY(rnd() * 6), new Vector3(1, 0.8 + rnd() * 0.3, 1), at(0.2, 0.45), rnd(), 0, true, 0.3);
  for (let x = EXP.x0 + 40; x < EXP.x1; x += tiers(90, 130, 180)) { k.lamp(x, EXP.n0 - 4.5, -Math.PI / 2, (x - EXP.x0) / 3000, at(0.15, 0.4)); }

  await pause();
  // ---------- Cable-stayed bridge over the lagoon ----------
  {
    const deckY = 26, half = 30, rampEnd = SHORE + 120, far = SHORE + 1900, W0: Win = at(0.05, 0.4);
    // Ramp and deck: asphalt carriageways, a concrete slab, parapets.
    for (const [c0, c1] of [[-half + 3, -1], [1, half - 3]] as const) {
      strip(asp, "z", EXP_S, rampEnd, BRIDGE_X + c0, BRIDGE_X + c1, W0, 40, CW, 0.62, deckY);
      strip(asp, "z", rampEnd, far, BRIDGE_X + c0, BRIDGE_X + c1, W0, 40, CW, deckY, deckY);
    }
    place(0, 0);
    setGrow([W0[0], W0[1], -3, 0]);
    plaster.col = new Color("#a3a19b");
    plaster.box(BRIDGE_X, deckY - 2.2, (rampEnd + far) / 2, half * 2, 4, far - rampEnd);
    trim.col = new Color("#cfcdc6");
    for (const sx of [-1, 1]) trim.box(BRIDGE_X + sx * (half - 1.2), deckY + 1.6, (rampEnd + far) / 2, 1.6, 3.2, far - rampEnd);
    // Ramp sides (embankment walls).
    plaster.col = new Color("#8f8c84");
    for (const sx of [-1, 1]) {
      const x = BRIDGE_X + sx * half;
      plaster.tri([x, 0, EXP_S], [x, 0, rampEnd], [x, deckY, rampEnd], [EXP_S / 7, 0], [rampEnd / 7, 0], [rampEnd / 7, deckY / 7], 0, 0, 0, [sx, 0, 0]);
    }
    // Piers from the water.
    plaster.col = new Color("#9c9a94");
    for (let z = rampEnd + 90; z < far; z += 110) { setGrow([W0[0], W0[0] + (W0[1] - W0[0]) * 0.6, -2, 0]); plaster.box(BRIDGE_X, deckY / 2 - 3, z, 10, deckY, 34); }
    // Pylon (an H frame) and stay cables fanning to the deck on both sides.
    const pz = SHORE + 520, top = 250, PW: Win = at(0.15, 0.5);
    setGrow([PW[0], PW[1], -2, 0]); plaster.col = new Color("#c9c6bd");
    for (const sx of [-1, 1]) plaster.box(BRIDGE_X + sx * (half + 4), top / 2 - 2, pz, 8, top + 4, 12);
    plaster.box(BRIDGE_X, deckY - 6, pz, half * 2 + 16, 6, 12); plaster.box(BRIDGE_X, top - 30, pz, half * 2 + 16, 8, 10);
    setGrow([PW[1] - 0.01, PW[1] + 0.02, deckY, 0]); trim.col = new Color("#eceae4");
    for (const sx of [-1, 1]) for (const dir of [-1, 1]) for (let i = 1; i <= 8; i++)
      trim.strut([BRIDGE_X + sx * (half + 4), top - 8 - i * 6, pz], [BRIDGE_X + sx * (half - 2), deckY + 2, pz + dir * (40 + i * 52)], 0.7);
    for (let z = rampEnd + 40; z < far; z += tiers(120, 170, 240)) for (const sx of [-1, 1]) k.lamp(BRIDGE_X + sx * (half - 2), z, sx > 0 ? Math.PI : 0, (z - SHORE) / 2000, at(0.3, 0.5), deckY);
  }

  await pause();
  // ---------- Transport terminal: a vaulted hall, bus canopies, a paved forecourt ----------
  {
    const { x, z } = TERMINAL, Wt: Win = at(0.1, 0.55), len = 320;
    place(x, z);
    setGrow([Wt[0], Wt[0] + (Wt[1] - Wt[0]) * 0.5, 0, 0]);
    plaster.col = new Color("#d6d4cd"); plaster.box(0, 15, 0, len, 30, 60);
    setGrow([Wt[0] + (Wt[1] - Wt[0]) * 0.3, Wt[0] + (Wt[1] - Wt[0]) * 0.6, 4, 0]);
    lit.box(0, 16, 30.2, len - 20, 20, 0.6);
    trim.col = new Color("#2a4f9c"); trim.box(0, 28, 30.6, len, 3, 1);
    setGrow([Wt[0] + (Wt[1] - Wt[0]) * 0.5, Wt[1], 0, 14]);
    roof.col = new Color("#b7bcc2");
    const vault = new CylinderGeometry(36, 36, len + 10, 24, 1, true, -Math.PI / 2, Math.PI);
    vault.rotateZ(Math.PI / 2); vault.scale(1, 0.55, 1); vault.translate(0, 30, 0);
    roof.geo(vault);
    // Bus canopies on slim columns over the bays.
    for (let i = 0; i < 4; i++) {
      const cx = -120 + i * 80;
      setGrow([Wt[0] + (Wt[1] - Wt[0]) * 0.6, Wt[1], 0, 0]); trim.col = new Color("#c9ccd1");
      for (const dz of [52, 88]) trim.box(cx, 11, dz, 1.6, 22, 1.6);
      roof.grow = [Wt[0] + (Wt[1] - Wt[0]) * 0.7, Wt[1], 0, 8]; roof.col = new Color("#d7dade");
      roof.box(cx, 22.6, 70, 64, 1.2, 50);
    }
    // Forecourt (I-shape pavers) and an access road to the expressway.
    strip(roads, "x", x - len / 2, x + len / 2, z + 32, EXP.n0 - 40, at(0.15, 0.45), 2.45 * 8, RW);
    strip(roads, "z", EXP.n0 - 40, EXP.n0, -575, -545, at(0.15, 0.3), 2.45 * 8, RW);
    // Buses in the bays: yellow and blue.
    const buses = tiers(6, 4, 3);
    for (let i = 0; i < buses; i++) {
      const it = k.batches.cars.add(new Vector3(x - 130 + i * 52, 0, z + 120), rotY(Math.PI / 2), new Vector3(2.8, 1.9, 1.75), at(0.45, 0.7), i / buses, 0, true, 0.3);
      it.c = i % 2 ? new Color("#2a4f9c") : new Color("#e2b31f");
    }
  }

  await pause();
  // ---------- Hospital: ward block and wing, window bands, an H sign, a paved car park ----------
  {
    const { x, z } = HOSPITAL, Wh: Win = at(0.2, 0.7), floors = 4, fh = 30, w = 260, d = 70;
    place(x, z);
    const white = new Color("#eceeec"), blue = new Color("#2f6db3");
    setGrow([Wh[0], Wh[0] + (Wh[1] - Wh[0]) * 0.55, 0, 0]);
    plaster.col = white; plaster.box(0, (floors * fh) / 2, 0, w, floors * fh, d);
    plaster.box(-100, (3 * fh) / 2, -d / 2 - 60, 70, 3 * fh, 120);
    for (let f = 0; f < floors; f++) {
      setGrow([Wh[0] + (Wh[1] - Wh[0]) * (0.35 + f * 0.08), Wh[1], f * fh + 8, 0]);
      const isLit = rnd() < 0.7;
      (isLit ? lit : dark).box(0, f * fh + 15, d / 2 + 0.2, w - 16, 12, 0.6);
      (rnd() < 0.6 ? lit : dark).box(0, f * fh + 15, -d / 2 - 0.2, w - 16, 12, 0.6);
      for (const sx of [-1, 1]) (rnd() < 0.5 ? lit : dark).box(sx * (w / 2 + 0.2), f * fh + 15, 0, 0.6, 12, d - 16);
      trim.col = blue; trim.box(0, f * fh + 1, 0, w + 1, 2, d + 1);
    }
    setGrow([Wh[1] - 0.02, Wh[1], floors * fh, 0]);
    trim.col = blue; trim.box(0, floors * fh + 16, d / 2 + 1, 32, 26, 1.6);
    trim.col = white; trim.box(-6, floors * fh + 16, d / 2 + 2, 3, 18, 1); trim.box(6, floors * fh + 16, d / 2 + 2, 3, 18, 1); trim.box(0, floors * fh + 16, d / 2 + 2, 12, 3, 1);
    // Helipad.
    trim.col = new Color("#3a3d42"); trim.geo(new CylinderGeometry(26, 26, 0.8, 24).translate(60, floors * fh + 0.5, 0));
    trim.col = white; trim.box(52, floors * fh + 1.1, 0, 3, 0.4, 18); trim.box(68, floors * fh + 1.1, 0, 3, 0.4, 18); trim.box(60, floors * fh + 1.1, 0, 16, 0.4, 3);
    // Entrance canopy.
    setGrow([Wh[0] + (Wh[1] - Wh[0]) * 0.5, Wh[1], 0, 0]); plaster.col = white;
    plaster.box(40, 18, d / 2 + 12, 60, 2, 24); for (const sx of [-1, 1]) plaster.box(40 + sx * 26, 9, d / 2 + 22, 2, 18, 2);
    // Car park and access road.
    strip(roads, "x", x - w / 2, x + w / 2, z + d / 2 + 30, z + d / 2 + 150, at(0.3, 0.6), 2.45 * 8, RW);
    strip(roads, "z", z + d / 2 + 150, EXP.n0, 690, 720, at(0.3, 0.5), 2.45 * 8, RW);
    const n = Math.round(14 * tierScale);
    for (let i = 0; i < n; i++) {
      const row = i % 2, cx = x - w / 2 + 20 + Math.floor(i / 2) * 34;
      k.batches.cars.add(new Vector3(cx, 0, z + d / 2 + 60 + row * 60), rotY(Math.PI / 2 + (rnd() - 0.5) * 0.06), ONE(), at(0.6, 0.85), rnd(), 0, true, 0.3).c = k.carColours[Math.floor(rnd() * k.carColours.length)];
    }
  }

  await pause();
  // ---------- Towers to the north: curtain walls on podiums ----------
  const curtainTex = curtain();
  const glass = new Builder(240);
  const glassMat = growPatch(own(new MeshStandardMaterial({ map: curtainTex.map, emissiveMap: curtainTex.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.22, metalness: 0.5 })), uP);
  const TOWERS: [number, number, number, number, number][] = [
    [-140, -520, 130, 110, 860], [360, -560, 140, 120, 980], [-380, -330, 110, 90, 560], [620, -360, 110, 90, 640],
    [120, -320, 100, 100, 520], [-620, -560, 100, 100, 460], [140, -820, 120, 120, 720],
  ];
  TOWERS.slice(0, tiers(7, 4, 3)).forEach(([x, z, w, d, h], i) => {
    const s0 = at(0.25 + i * 0.05, 0.25 + i * 0.05)[0], s1 = s0 + cs * 0.3;
    place(x, z); setGrow([s0 - cs * 0.08, s0, 0, 0]);
    plaster.col = new Color("#cfccc4"); plaster.box(0, 15, 0, w + 50, 30, d + 50);
    glass.place(x, z, 0); glass.grow = [s0, s1, 30, 0];
    glass.box(0, 30 + (h - 30) / 2, 0, w, h - 30, d);
    setGrow([s1 - 0.005, s1 + 0.01, h, 0]); trim.col = new Color("#dfe3e6"); trim.box(0, h + 6, 0, w - 10, 12, d - 10);
    if (i === 1) trim.box(0, h + 60, 0, 3, 100, 3);
  });
  strip(roads, "x", -800, 900, -230, -200, at(0.15, 0.4), 2.45 * 8, RW);

  await pause();
  // ---------- Mid-rise blocks and link roads fill the city between the landmarks ----------
  const MID: [number, number, number, number, number][] = [
    [-560, -60, 90, 70, 6], [850, -100, 90, 90, 9], [-380, 60, 60, 90, 5], [850, 150, 80, 120, 6], [-900, 380, 90, 80, 7],
    [1000, 420, 100, 80, 5], [-760, -60, 80, 80, 8], [900, -420, 100, 100, 14], [-860, -330, 90, 90, 12], [-360, 450, 70, 90, 4],
    [1050, -60, 80, 80, 10], [-900, 150, 80, 100, 5], [520, -800, 100, 90, 12], [-300, -760, 90, 90, 10], [1100, 200, 90, 90, 5], [850, 450, 90, 80, 7],
  ];
  const tones = ["#d8d3c8", "#c9cdd1", "#e3dccb", "#bfc4c2", "#d6cbb8"].map((c) => new Color(c));
  MID.slice(0, tiers(16, 7, 5)).forEach(([x, z, w, d, fl], i) => {
    const s0 = C[0] + cs * (0.2 + (i % 8) * 0.05), s1 = s0 + cs * 0.22, fh = 26;
    place(x, z, 0);
    setGrow([s0, s1, 0, 0]); plaster.col = tones[i % tones.length]; plaster.box(0, (fl * fh) / 2, 0, w, fl * fh, d);
    for (let f = 0; f < fl; f++) {
      setGrow([s0 + (s1 - s0) * (f / fl), s1, f * fh + 8, 0]);
      for (const sz of [-1, 1]) (rnd() < 0.45 ? lit : dark).box(0, f * fh + 13, sz * (d / 2 + 0.2), w - 10, 9, 0.6);
      for (const sx of [-1, 1]) (rnd() < 0.35 ? lit : dark).box(sx * (w / 2 + 0.2), f * fh + 13, 0, 0.6, 9, d - 10);
    }
    setGrow([s1 - 0.005, s1 + 0.01, fl * fh, 0]); trim.col = new Color("#e9e7e1"); trim.box(0, fl * fh + 2, 0, w + 1, 4, d + 1);
  });
  for (const [x0, x1] of [[-345, -321], [334, 358]] as const) strip(asp, "z", -215, EXP.n0, x0, x1, at(0.1, 0.35), 40, 24);

  await pause();
  // ---------- Works site: a tower's concrete frame, Lebanese hollow-block infill walls, a tower crane ----------
  const infill = new Batch([new BoxGeometry(1, 1, 1)], [k.wallBlockMat], true);
  {
    const { x, z, half, floors, storey } = SITE, Wf: Win = at(0.25, 0.85), per = (Wf[1] - Wf[0]) / floors;
    place(0, 0);
    // Hoarding in Norstar navy with a gold band, an entrance off the expressway.
    const hx0 = 360, hx1 = 640, hz0 = z - 100, hz1 = EXP.n0 - 12, hh = 12;
    setGrow([C[0], C[0] + cs * 0.1, 0, 0]); plaster.col = new Color("#0e2550");
    plaster.box(hx0, hh / 2, (hz0 + hz1) / 2, 1.2, hh, hz1 - hz0); plaster.box(hx1, hh / 2, (hz0 + hz1) / 2, 1.2, hh, hz1 - hz0);
    plaster.box((hx0 + hx1) / 2, hh / 2, hz0, hx1 - hx0, hh, 1.2);
    plaster.box((hx0 + GATE_X[0]) / 2, hh / 2, hz1, GATE_X[0] - hx0, hh, 1.2); plaster.box((GATE_X[1] + hx1) / 2, hh / 2, hz1, hx1 - GATE_X[1], hh, 1.2);
    trim.col = new Color("#F4CD75"); trim.box((GATE_X[1] + hx1) / 2, hh + 0.5, hz1, hx1 - GATE_X[1], 1, 1.4); trim.box((hx0 + GATE_X[0]) / 2, hh + 0.5, hz1, GATE_X[0] - hx0, 1, 1.4);
    strip(roads, "z", hz1 - 30, EXP.n0, GATE_X[0], GATE_X[1], at(0.05, 0.2), 2.45 * 8, RW);
    // Frame: columns and slabs, floor by floor.
    const conc = new Color("#a4a29c");
    for (let f = 0; f < floors; f++) {
      const y0 = f * storey, g0 = Wf[0] + f * per;
      setGrow([g0, g0 + per * 1.6, y0, 0]); plaster.col = conc;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) plaster.box(x - half + 2 + i * (half - 2) / 2, y0 + storey / 2, z - half + 2 + j * (half - 2) / 2, 4, storey, 4);
      setGrow([g0 + per, g0 + per * 2, y0 + storey - 2.5, 0]);
      plaster.box(x, y0 + storey - 1.25, z, half * 2 + 4, 2.5, half * 2 + 4);
    }
    // Lebanese hollow-block infill walls on the lower floors (window openings left in every third bay).
    const infillFloors = tiers(4, 2, 2), courses = Math.floor((storey - 2.5) / H);
    for (let f = 0; f < infillFloors; f++) for (let side = 0; side < 4; side++) {
      const n = Math.floor((half * 2) / L);
      for (let c = 0; c < courses; c++) for (let i = 0; i < n; i++) {
        const bay = Math.floor(i / 5);
        if (bay % 3 === 1 && c >= 5 && c <= 10) continue;
        const a = -half + (i + 0.5) * L + (c % 2 ? L / 2 : 0);
        if (a + L / 2 > half) continue;
        const y = f * storey + c * H + H / 2, o = half - BW / 2;
        const pos = side === 0 ? new Vector3(x + a, y, z + o) : side === 1 ? new Vector3(x + o, y, z - a) : side === 2 ? new Vector3(x - a, y, z - o) : new Vector3(x - o, y, z + a);
        const g0 = Wf[0] + (f + 1.5) * per;
        infill.add(pos, rotY(side % 2 ? Math.PI / 2 : 0), new Vector3(L * 0.985, H * 0.975, BW), [g0, g0 + per * 2.5], (c + i / n) / courses, 3, false, 0.04);
      }
    }
    // Pallets of blocks on the ground by the gate.
    for (let s = 0; s < 2; s++) for (let lvl = 0; lvl < 4; lvl++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
      k.batches.site.add(new Vector3(470 + s * 26 + (i - 1) * L, lvl * H + H / 2 + 0.4, hz1 - 40 + (j - 0.5) * BW), new Quaternion(), ONE(), at(0.3, 0.5), lvl / 4, 3, false, 0.2);
    // Tower crane: lattice mast, jib and counter-jib, cab, counterweight, a pallet on the hook.
    const yel = new Color("#e2b23c"), { x: cx, z: cz, h: ch, jib } = CRANE, m = 3.2;
    setGrow([C[0] + cs * 0.05, C[0] + cs * 0.25, 0, 0]); trim.col = yel;
    for (const [dx, dz] of [[-m, -m], [m, -m], [m, m], [-m, m]]) trim.box(cx + dx, ch / 2, cz + dz, 0.9, ch, 0.9);
    for (let y = 0; y < ch; y += 14) {
      trim.strut([cx - m, y, cz - m], [cx + m, y + 14, cz - m], 0.5); trim.strut([cx + m, y, cz + m], [cx - m, y + 14, cz + m], 0.5);
      trim.strut([cx - m, y, cz + m], [cx - m, y + 14, cz - m], 0.5); trim.strut([cx + m, y, cz - m], [cx + m, y + 14, cz + m], 0.5);
    }
    setGrow([C[0] + cs * 0.22, C[0] + cs * 0.32, 0, 40]); trim.col = yel;
    for (const dz of [-m, m]) { trim.box(cx + jib / 2, ch + 1, cz + dz, jib, 1, 0.8); trim.box(cx - 50, ch + 1, cz + dz, 100, 1, 0.8); }
    trim.box(cx + jib / 2, ch + 9, cz, jib, 0.8, 0.8);
    for (let xx = 0; xx < jib; xx += 12) { trim.strut([cx + xx, ch + 1, cz - m], [cx + xx + 6, ch + 9, cz], 0.45); trim.strut([cx + xx + 6, ch + 9, cz], [cx + xx + 12, ch + 1, cz + m], 0.45); }
    trim.strut([cx, ch + 40, cz], [cx + jib * 0.8, ch + 9, cz], 0.5); trim.strut([cx, ch + 40, cz], [cx - 90, ch + 2, cz], 0.5);
    trim.box(cx, ch + 20, cz, 2, 40, 2);
    trim.col = new Color("#5d6166"); trim.box(cx - 85, ch - 4, cz, 18, 10, 10);
    trim.col = new Color("#e8e6df"); trim.box(cx + 6, ch - 6, cz + 6, 7, 7, 7);
    const hookX = cx + 178, hookY = 260;
    trim.col = new Color("#2a2d31"); trim.strut([hookX, ch, cz], [hookX, hookY + 10, cz], 0.3);
    for (let lvl = 0; lvl < 3; lvl++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
      infill.add(new Vector3(hookX + (i - 1) * L, hookY + lvl * H + H / 2, cz + (j - 0.5) * BW), new Quaternion(), new Vector3(L * 0.985, H * 0.975, BW), at(0.3, 0.36), lvl / 3, 30, false, 0.6);
  }

  await pause();
  // ---------- The Norstar truck ----------
  const truck = new Group();
  const navyPaint = own(new MeshStandardMaterial({ color: 0x12264d, roughness: 0.55, metalness: 0.1 }));
  const chassisMat = own(new MeshStandardMaterial({ color: 0x24272b, roughness: 0.7, metalness: 0.4 }));
  const tyreMat = own(new MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }));
  const windscreen = own(new MeshStandardMaterial({ color: 0x0f161e, roughness: 0.1, metalness: 0.8 }));
  const liveryMat = own(new MeshStandardMaterial({ map: livery(), roughness: 0.5 }));
  // Parts are merged per material (five draw calls for the whole truck body).
  const parts = new Map<Material, BufferGeometry[]>();
  const part = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, ry = 0) => {
    geo.applyMatrix4(new Matrix4().makeRotationY(ry).setPosition(x, y, z));
    parts.set(mat, [...(parts.get(mat) ?? []), geo]);
  };
  part(new BoxGeometry(22, 22, 22), navyPaint, 40, 18, 0);                // cab
  part(new BoxGeometry(1, 9, 19), windscreen, 51.1, 22, 0);              // windscreen
  part(new BoxGeometry(92, 4, 20), chassisMat, 2, 6, 0);                 // chassis
  part(new BoxGeometry(64, 2, 23), chassisMat, -14, 9, 0);               // bed
  for (const sz of [-1, 1]) {
    part(new BoxGeometry(64, 9, 0.6), navyPaint, -14, 14.5, sz * 11.5);  // sideboards
    part(new PlaneGeometry(36, 9), liveryMat, -14, 14.5, sz * 11.85, sz > 0 ? 0 : Math.PI);
    part(new PlaneGeometry(14, 3.5), liveryMat, 40, 14, sz * 11.05, sz > 0 ? 0 : Math.PI);
  }
  for (const wx of [38, -10, -24]) for (const sz of [-1, 1]) part(new CylinderGeometry(4.6, 4.6, 3, 14).rotateX(Math.PI / 2), tyreMat, wx, 4.6, sz * 9.5);
  for (const [mat, geos] of parts) { const me = new Mesh(mergeGeometries(geos)!, mat); me.castShadow = me.receiveShadow = true; truck.add(me); }
  // Three pallets of hollow blocks on the bed: real blocks on top (high tier), plain blocks below.
  {
    const box = new BoxGeometry(L * 0.985, H * 0.975, BW);
    const stacks = [-34, -14, 6], perStack = 4 * 10;
    const lower = new InstancedMesh(box, k.blockMat, stacks.length * perStack * 3);
    const topGeo = q.tier === "high" ? modelFor("concrete", 9, true).geos[0] : box;
    const upper = new InstancedMesh(topGeo, k.blockMat, stacks.length * perStack);
    const m4 = new Matrix4(), qq = new Quaternion();
    let li = 0, ui = 0;
    for (const sx of stacks) for (let lvl = 0; lvl < 4; lvl++) for (let i = 0; i < 4; i++) for (let j = 0; j < 10; j++) {
      m4.compose(new Vector3(sx + (i - 1.5) * L, 10 + lvl * H + H / 2, (j - 4.5) * BW), qq, ONE());
      if (lvl === 3) upper.setMatrixAt(ui++, m4); else lower.setMatrixAt(li++, m4);
    }
    for (const im of [lower, upper]) { im.castShadow = im.receiveShadow = true; truck.add(im); }
  }
  truck.visible = false;
  world.add(truck);
  // Route lengths for travel by distance.
  const segs = ROUTE.slice(1).map((pt, i) => Math.hypot(pt[0] - ROUTE[i][0], pt[1] - ROUTE[i][1]));
  const total = segs.reduce((a, s) => a + s, 0);
  const along = (dist: number) => {
    let d = Math.max(0, Math.min(total, dist));
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) { const t = segs[i] ? d / segs[i] : 0, a = ROUTE[i], b2 = ROUTE[i + 1]; return [a[0] + (b2[0] - a[0]) * t, a[1] + (b2[1] - a[1]) * t]; }
      d -= segs[i];
    }
    return ROUTE[ROUTE.length - 1];
  };
  const truckPos = new Vector3();

  await pause();
  // ---------- Mount ----------
  // Cast shadows on the high tier only (the whole city would otherwise go through every shadow pass).
  const cast = q.tier === "high", M = k.mats;
  const meshes = [
    k.mount(plaster, M.plaster, cast), k.mount(roof, M.roof, cast), k.mount(trim, M.trim, cast), k.mount(lit, M.lit, false), k.mount(dark, M.dark, false),
    k.mount(roads, M.road, false), k.mount(asp, aspMat, false), k.mount(water, waterMat, false), k.mount(glass, glassMat, cast),
  ].filter((m): m is Mesh => !!m);
  infill.mount(world, 0.07);

  return {
    batches: [infill],
    /** Where the truck is now (for its label). */
    truckPos,
    /** Points for the product labels. */
    anchors: {
      walkway: new Vector3(-120, 1, EXP.n0 - 4.5),
      infill: new Vector3(SITE.x, 2 * SITE.storey, SITE.z + SITE.half),
      forecourt: new Vector3(TERMINAL.x, 1, TERMINAL.z + 200),
      carPark: new Vector3(HOSPITAL.x, 1, HOSPITAL.z + 130),
      bridge: new Vector3(BRIDGE_X, 28, SHORE + 200),
      site: new Vector3(SITE.x, 0, SITE.z),
      crane: new Vector3(CRANE.x, CRANE.h, CRANE.z),
    },
    update(p: number) {
      // Before the city beat none of it has started: skip its vertices entirely.
      const on = p > C[0] - 0.005;
      for (const m of meshes) m.visible = on;
      const t = span(p, STORY.truck);
      truck.visible = p > STORY.truck[0] - 0.01 && p < STORY.dissolve[1];
      if (!truck.visible) return;
      const e = 1 - (1 - t) * (1 - t), d = e * total;
      const [x, z] = along(d), [x2, z2] = along(d + 14);
      truck.position.set(x, 0, z);
      if (Math.hypot(x2 - x, z2 - z) > 0.01) truck.rotation.y = Math.atan2(-(z2 - z), x2 - x);
      truckPos.set(x, 44, z);
    },
    dusk(d: number) { glassMat.emissiveIntensity = 0.95 * d; },
    textures: [curtainTex.map, curtainTex.emissive, liveryMat.map!] as Texture[],
  };
}
