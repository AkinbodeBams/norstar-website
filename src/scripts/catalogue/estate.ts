// The Lagos estate that grows around the story's first house (continuous edition, Stage B).
// Everything is laid out on one plan: two streets and an avenue of interlocking I-shape pavers
// (two-colour bands, kerbs from the interlock block, U-channel drains), rows of walled plots
// with bungalows, duplexes and a terrace (rendered walls, long-span roof sheets, windows,
// porches, balconies), one building still in exposed hollow blocks under scaffolding, and a
// hollow-block boundary wall with a gatehouse and sliding gate. Palms, shade trees, street
// lights and cars finish it; at dusk windows and lamps come on.
//
// Cost: finished houses, yards and fences are merged per material (a handful of draw calls for
// the whole estate) and rise in the vertex shader from one progress uniform (aGrow: start, end,
// base, drop), so nothing is rebuilt on the CPU while scrolling. Roads and drains are textured
// strips revealed along their length (aLay); real paver instances are laid only on the stretch
// in front of the first house, where the camera is close. Repeated objects are instanced
// (Batch). The number of buildings, trees, cars and lamps follows the quality tier.
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CustomBlending, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, OneFactor, PlaneGeometry,
  Points, PointsMaterial, Quaternion, RGBADepthPacking, RepeatWrapping, SRGBColorSpace, SrcAlphaFactor, Vector3, ZeroFactor,
  type Group, type Material, type Texture,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { STORY } from "../../content/story";
import { buildCity } from "./city";
import { Batch } from "./build-scene";
import { H, IB, L, SIZES, modelFor, type ProductMaterials } from "./geometry";
import { quiet, type Quality } from "../stage/quality";

export type Win = readonly [number, number];
export type Grow = [number, number, number, number];
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const span = (p: number, w: Win) => clamp01((p - w[0]) / (w[1] - w[0]));
const Y_AXIS = new Vector3(0, 1, 0);
const rotY = (a: number) => new Quaternion().setFromAxisAngle(Y_AXIS, a);
const ONE = () => new Vector3(1, 1, 1);
export const ALWAYS: Grow = [-2, -1, 0, 0];
const BW = SIZES[9];

// ---------- Plan (scene units: 1 ≈ 115 mm; the first house is at the origin, facing +z) ----------
export const PAVER_ROWS = 24, ROW_P = 1.55, COL_P = 2.45, BAND = 8;
export const RW = PAVER_ROWS * ROW_P;               // road width: 24 rows of I-shape pavers
const EDGE = 6;                                      // kerb, drain and verge between road and plot wall
const PLOT = { hx: 39, hz: 31.2 };                   // walled plot (same as the first house's compound)
export const S1 = { z0: 40, z1: 40 + RW, x0: -248, x1: 0 };   // front street (x1 set below)
const ROW_B = S1.z1 + EDGE + PLOT.hz;
const ROW_C = ROW_B + PLOT.hz + 6 + PLOT.hz;
const S2 = { z0: ROW_C + PLOT.hz + EDGE, z1: 0, x0: -248, x1: 0 };
S2.z1 = S2.z0 + RW;
const ROW_D = S2.z1 + EDGE + PLOT.hz;
export const AV = { x0: 246, x1: 246 + RW };        // the avenue to the gate
S1.x1 = AV.x1; S2.x1 = AV.x0;
export const WALL = { x0: -260, x1: AV.x1 + 47, z0: -PLOT.hz - 14, z1: ROW_D + PLOT.hz + 14 };
const GATE = [AV.x0 - 2, AV.x1 + 2] as const;
const PATCH = [-49, 49] as const;                    // real pavers on the street in front of the first house
/** Centre of the estate (for the aerial camera) and its rough radius. */
export const ESTATE_CENTRE = new Vector3((WALL.x0 + WALL.x1) / 2, 0, (WALL.z0 + WALL.z1) / 2);

// ---------- Shader patches ----------
/** Vertex rise from one progress uniform: aGrow = (start, end, base y, drop). Drop 0 grows the
 *  part up from its base; drop > 0 lowers it into place. Before its start a part is collapsed. */
export function growPatch<M extends Material>(m: M, u: { value: number }): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    s.uniforms.uP = u;
    s.vertexShader = s.vertexShader
      .replace("void main() {", "attribute vec4 aGrow;\nuniform float uP;\nvoid main() {")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
{ float gk = clamp((uP - aGrow.x) / max(1e-5, aGrow.y - aGrow.x), 0.0, 1.0); gk = gk * gk * (3.0 - 2.0 * gk);
  if (aGrow.w > 0.0) transformed.y += (1.0 - gk) * aGrow.w; else transformed.y = aGrow.z + (transformed.y - aGrow.z) * gk;
  if (gk <= 0.0) transformed = vec3(0.0); }`);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|grow";
  return m;
}
/** Reveal along a strip: aLay = (start, end, t along the strip 0–1); the part of the strip
 *  past the laying front is discarded. */
export function layPatch<M extends Material>(m: M, u: { value: number }): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    s.uniforms.uP = u;
    s.vertexShader = s.vertexShader
      .replace("void main() {", "attribute vec3 aLay;\nuniform float uP;\nvarying float vLay;\nvoid main() {\nvLay = aLay.z - clamp((uP - aLay.x) / max(1e-5, aLay.y - aLay.x), 0.0, 1.0);");
    s.fragmentShader = s.fragmentShader.replace("void main() {", "varying float vLay;\nvoid main() {\nif (vLay > 0.0) discard;");
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|lay";
  return m;
}
/** Ground spreads out from the first house as uR grows, its edge feathered into the page. */
export function spreadPatch<M extends Material>(m: M, r: { value: number }): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, rr) => {
    prev?.call(m, s, rr);
    s.uniforms.uR = r;
    s.vertexShader = s.vertexShader
      .replace("void main() {", "varying vec2 vXZ;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "varying vec2 vXZ;\nuniform float uR;\nvoid main() {\nif (length(vXZ) > uR) discard;")
      .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= 1.0 - smoothstep(uR * 0.55, uR, length(vXZ));\n#include <premultiplied_alpha_fragment>");
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|spread";
  return m;
}

/** Hands the main thread back between slices of the build, so scrolling never stalls on it
 *  (the build runs after the first scroll, with smooth scrolling on the same thread). */
export const pause = () => new Promise<void>((r) => {
  const s = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) void s.yield().then(r); else setTimeout(r, 0);
});

// ---------- Geometry builder: boxes and triangles into one non-indexed buffer ----------
const _p = new Vector3(), _n = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3();
export class Builder {
  private P: number[] = []; private N: number[] = []; private U: number[] = []; private C: number[] = []; private G: number[] = []; private Y: number[] = [];
  base = new Matrix4(); m = new Matrix4();
  col = new Color(1, 1, 1);
  grow: Grow = ALWAYS;
  lay: [number, number, number] = [-2, -1, 0];
  constructor(public uvScale = 7, private hasLay = false) {}
  get count() { return this.P.length / 3; }
  place(x: number, z: number, rot = 0) { this.base.makeRotationY(rot).setPosition(x, 0, z); this.m.copy(this.base); return this; }
  /** Work on one face of the current building: local +z becomes that face's outward normal. */
  face(angle: number, offset: number) { this.m.copy(this.base).multiply(new Matrix4().makeRotationY(angle)).multiply(new Matrix4().makeTranslation(0, 0, offset)); return this; }
  reset() { this.m.copy(this.base); return this; }
  private push(p: Vector3, n: Vector3, u: number, v: number, t = 0) {
    this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.U.push(u, v); this.C.push(this.col.r, this.col.g, this.col.b);
    this.G.push(...this.grow);
    if (this.hasLay) this.Y.push(this.lay[0], this.lay[1], t);
  }
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) {
    const g = new BoxGeometry(sx, sy, sz);
    g.translate(cx, cy, cz);
    this.geo(g);
  }
  /** Any geometry in the current local frame (planar uvs from world position). Disposes it. */
  geo(src: BufferGeometry) {
    const g = src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    g.applyMatrix4(this.m);
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i); _n.fromBufferAttribute(nor, i);
      const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
      const [u, v] = ay >= ax && ay >= az ? [_p.x, _p.z] : ax >= az ? [_p.z, _p.y] : [_p.x, _p.y];
      this.push(_p, _n, u / this.uvScale, v / this.uvScale);
    }
    g.dispose();
  }
  /** A square-section strut from a to b (local), e.g. bridge cables and crane lattice. */
  strut(a: number[], b: number[], t: number) {
    const A = new Vector3().fromArray(a), B = new Vector3().fromArray(b), len = A.distanceTo(B);
    const g = new BoxGeometry(t, t, len);
    g.applyMatrix4(new Matrix4().lookAt(B, A, Math.abs(B.x - A.x) + Math.abs(B.z - A.z) < 1e-6 ? new Vector3(1, 0, 0) : Y_AXIS).setPosition(A.clone().add(B).multiplyScalar(0.5)));
    this.geo(g);
  }
  /** A triangle in the current local frame, explicit uvs; the normal faces up, or along `out` (local). */
  tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], ta = 0, tb = 0, tc = 0, out?: number[]) {
    _a.fromArray(a).applyMatrix4(this.m); _b.fromArray(b).applyMatrix4(this.m); _c.fromArray(c).applyMatrix4(this.m);
    _n.subVectors(_b, _a).cross(_p.subVectors(_c, _a)).normalize();
    const want = out ? new Vector3().fromArray(out).transformDirection(this.m) : Y_AXIS;
    let flip = false;
    if (_n.dot(want) < 0) { _n.negate(); flip = true; }
    const vs: [Vector3, number[], number][] = [[_a.clone(), ua, ta], [_b.clone(), ub, tb], [_c.clone(), uc, tc]];
    if (flip) vs.reverse();
    for (const [v, uv, t] of vs) this.push(v, _n, uv[0], uv[1], t);
  }
  /** Quad a-b-c-d (counter-clockwise seen from its front). */
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], t = [0, 0, 0, 0]) {
    this.tri(a, b, c, ua, ub, uc, t[0], t[1], t[2]); this.tri(a, c, d, ua, uc, ud, t[0], t[2], t[3]);
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.P, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.N, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.U, 2));
    g.setAttribute("color", new Float32BufferAttribute(this.C, 3));
    g.setAttribute("aGrow", new Float32BufferAttribute(this.G, 4));
    if (this.hasLay) g.setAttribute("aLay", new Float32BufferAttribute(this.Y, 3));
    g.computeBoundingSphere();
    // The plain arrays are large and the builders outlive the build (closures): let them go.
    this.P = []; this.N = []; this.U = []; this.C = []; this.G = []; this.Y = [];
    return g;
  }
}

// ---------- Canvas textures ----------
export function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; }
export function tex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}
/** I-shape paver road, one tile = BAND columns along the road × all rows across it: a grey field,
 *  two charcoal rows at each edge and a charcoal column every BAND (cross bands). Matches the
 *  real paver patch exactly, so the two meet without a seam. */
export function roadTextures(field: string, dark: string) {
  const cw = 64, rh = 40, W = cw * BAND, Hh = rh * PAVER_ROWS;
  const [c, g] = canvas(W, Hh), [cb, gb] = canvas(W, Hh);
  g.fillStyle = "#2a2927"; g.fillRect(0, 0, W, Hh);
  gb.fillStyle = "#000"; gb.fillRect(0, 0, W, Hh);
  // The I-shape outline from the catalogue (2.4 × 1.5), in cell pixels.
  const pts = [[-1.2, -0.75], [-0.85, -0.75], [-0.7, -0.45], [0.7, -0.45], [0.85, -0.75], [1.2, -0.75], [1.2, 0.75], [0.85, 0.75], [0.7, 0.45], [-0.7, 0.45], [-0.85, 0.75], [-1.2, 0.75]];
  const sx = cw / COL_P, sy = rh / ROW_P;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const base = [new Color(field), new Color(dark)];
  for (let col = 0; col < BAND; col++) for (let row = 0; row < PAVER_ROWS; row++) {
    const isDark = col === 0 || row < 2 || row >= PAVER_ROWS - 2;
    const k = 0.92 + rnd() * 0.16, cc = base[isDark ? 1 : 0].clone().multiplyScalar(k);
    const px = (col + 0.5) * cw, py = (row + 0.5) * rh;
    for (const [ctx, fill] of [[g, `#${cc.getHexString()}`], [gb, `rgb(${150 + rnd() * 40 | 0},${150},${150})`]] as const) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(px + x * sx * 0.97, py + y * sy * 0.94) : ctx.moveTo(px + x * sx * 0.97, py + y * sy * 0.94)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
  }
  // Grain over the colour map.
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + rnd() * 0.06})`; g.fillRect(rnd() * W, rnd() * Hh, 1.5, 1.5); }
  return { map: tex(c, true), bump: tex(cb, false) };
}
/** Long-span roof sheet: corrugations across u. */
function corrugation() {
  const [c, g] = canvas(64, 4);
  for (let x = 0; x < 64; x++) { const v = 128 + Math.sin((x / 64) * Math.PI * 2) * 110; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 4); }
  return tex(c, false);
}
export function radial(stops: [number, string][]) {
  const n = 128, [c, g] = canvas(n, n), grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach(([o, s]) => grad.addColorStop(o, s));
  g.fillStyle = grad; g.fillRect(0, 0, n, n);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------- Palettes ----------
const PLASTER = ["#e9dfc8", "#dccaa6", "#cfcfca", "#e6d3b3", "#d9d2c3"].map((c) => new Color(c));
const ROOFS = ["#3a3d42", "#7d3426", "#2c5141", "#3a3d42", "#5b2b24"].map((c) => new Color(c));
const CARS = ["#d9dcdf", "#9ea3a8", "#1c1f24", "#22324f", "#7b1f22", "#e8e8e6", "#4a4f55"].map((c) => new Color(c));
const WHITE = new Color("#ece9e2"), BRONZE = new Color("#3a342e"), WOOD = new Color("#5a3a25"), METAL = new Color("#2a2d31");
const YARD = new Color("#8a877f"), LAWN = new Color("#4c5c35");

export interface EstateCtx {
  world: Group;
  q: Quality;
  coarse: boolean;
  own: <M extends Material>(m: M) => M;
  /** Lays a rectangular ring of hollow-block walls (film-scene's `walls`). */
  walls: (batch: Batch, o: { cx: number; cz: number; nx: number; nz: number; courses: number; win: Win; front?: { span: [number, number]; c: [number, number] }[]; back?: { span: [number, number]; c: [number, number] }[]; left?: { span: [number, number]; c: [number, number] }[]; right?: { span: [number, number]; c: [number, number] }[]; drop?: number; dur?: number }) => { HX: number; HZ: number };
  mats: { wall: ProductMaterials; lebanese: ProductMaterials; kerb: ProductMaterials; road: ProductMaterials; roadDark: ProductMaterials; beam: MeshStandardMaterial };
  /** House 1, for the finishing beat: centre z, outer size, top of the walls. */
  first: { cz: number; HX: number; HZ: number; top: number; front: number };
  /** Adds a baked footprint shadow (low tier) that fades in over `win`. */
  footprint: (x: number, z: number, sx: number, sz: number, win: Win, rot?: number) => void;
}

export async function buildEstate(ctx: EstateCtx) {
  const { world, q, own } = ctx;
  const tierScale = q.tier === "high" ? 1 : q.tier === "medium" ? 0.62 : 0.36;
  const maxPlots = q.tier === "high" ? 18 : q.tier === "medium" ? 8 : 6;
  const uP = { value: 0 }, uR = { value: 0 };
  let seed = 29, firstRidge = 0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

  // ---------- Materials (all dissolve with the story; houses rise from uP) ----------
  const bump = ctx.mats.wall.main.bumpMap ?? undefined;
  const grown = <M extends MeshStandardMaterial>(m: M) => growPatch(own(m), uP);
  const plasterMat = grown(new MeshStandardMaterial({ vertexColors: true, roughness: 0.93, bumpMap: bump, bumpScale: 0.35 }));
  const roofMat = grown(new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.38, bumpMap: corrugation(), bumpScale: 1.4, side: DoubleSide }));
  const trimMat = grown(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
  const glassDark = grown(new MeshStandardMaterial({ color: 0x1a222c, roughness: 0.2, metalness: 0.4 }));
  const glassLit = grown(new MeshStandardMaterial({ color: 0x1a222c, roughness: 0.2, metalness: 0.4, emissive: 0xffb25e, emissiveIntensity: 0 }));
  const groundMat = spreadPatch(own(new MeshLambertMaterial({ vertexColors: true })), uR); // full-screen in the city shots: the cheapest lit material
  const road = roadTextures("#8b8780", "#55585c");
  const roadMat = layPatch(own(new MeshStandardMaterial({ map: road.map, bumpMap: road.bump, bumpScale: 1.2, roughness: 0.9 })), uP);
  const civilMat = layPatch(own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, bumpMap: bump, bumpScale: 0.6 })), uP);
  const depth = () => growPatch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), uP);

  const plaster = new Builder(7), roof = new Builder(1), trim = new Builder(7), lit = new Builder(7), dark = new Builder(7);
  const ground = new Builder(9), roads = new Builder(1, true), civil = new Builder(7, true);
  const kit = [plaster, roof, trim, lit, dark];
  const place = (x: number, z: number, rot: number) => kit.forEach((b) => b.place(x, z, rot));
  const face = (a: number, off: number) => kit.forEach((b) => b.face(a, off));
  const reset = () => kit.forEach((b) => b.reset());
  const setGrow = (g: Grow) => kit.forEach((b) => (b.grow = g));

  await pause();
  // ---------- Instanced parts ----------
  const box = new BoxGeometry(1, 1, 1);
  const metal = own(new MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.6 }));
  const lampHead = own(new MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.4, emissive: 0xffc77e, emissiveIntensity: 0 }));
  const poleGeo = new CylinderGeometry(0.28, 0.4, 24, 8); poleGeo.translate(0, 12, 0);
  const armGeo = new BoxGeometry(6, 0.4, 0.5); armGeo.translate(2.6, 23.6, 0);
  const headGeo = new BoxGeometry(2.6, 0.7, 1.2); headGeo.translate(5.2, 23.2, 0);
  const lamps = new Batch([poleGeo, armGeo, headGeo], [metal, metal, lampHead], true);
  const lampHeads: Vector3[] = [];
  // Palms: a slender trunk and a crown of drooping fronds. Shade trees: trunk and a lumpy canopy.
  const trunkMat = own(new MeshStandardMaterial({ color: 0x6d5a46, roughness: 0.95 }));
  const palmMat = own(new MeshStandardMaterial({ color: 0x4b7a3a, roughness: 0.8, side: DoubleSide }));
  const canopyMat = own(new MeshStandardMaterial({ color: 0x3b6331, roughness: 0.9, flatShading: true }));
  const palmTrunk = new CylinderGeometry(0.55, 0.95, 38, 7); palmTrunk.translate(0, 19, 0);
  const fronds = mergeGeometries(Array.from({ length: 9 }, (_, i) => {
    const f = new ConeGeometry(1.6, 17, 3, 1); f.scale(1, 1, 0.18); f.translate(0, 8.5, 0);
    f.rotateZ(-1.15 - (i % 2) * 0.3); f.rotateY((i / 9) * Math.PI * 2); f.translate(0, 38, 0);
    return f.toNonIndexed();
  }))!;
  const palms = new Batch([palmTrunk, fronds], [trunkMat, palmMat], true);
  const shadeTrunk = new CylinderGeometry(0.8, 1.2, 14, 7); shadeTrunk.translate(0, 7, 0);
  const canopy = mergeGeometries([[0, 19, 0, 10], [5, 16, 2, 7.5], [-4.5, 17, -2.5, 7.5], [1, 15, -5, 7]].map(([x, y, z, r]) => { const g = new IcosahedronGeometry(r, 1); g.translate(x, y, z); return g; }))!;
  const trees = new Batch([shadeTrunk, canopy], [trunkMat, canopyMat], true);
  // Cars: body and roof in the car's colour, a glass band, wheels.
  const paint = own(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.15 }));
  const carGlass = own(new MeshStandardMaterial({ color: 0x10161d, roughness: 0.1, metalness: 0.8 }));
  const tyre = own(new MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }));
  const body = new BoxGeometry(36, 5, 15.5); body.translate(0, 5, 0);
  const cabin = new BoxGeometry(18, 1.2, 13.2); cabin.translate(-2, 11.6, 0);
  const glassBand = new BoxGeometry(19, 3.6, 12.8); glassBand.translate(-2, 9.2, 0);
  const wheels = mergeGeometries([[-11.5, 7.2], [11.5, 7.2], [-11.5, -7.2], [11.5, -7.2]].map(([x, z]) => { const g = new CylinderGeometry(2.7, 2.7, 1.8, 12); g.rotateX(Math.PI / 2); g.translate(x, 2.7, z); return g; }))!;
  const cars = new Batch([body, cabin, glassBand, wheels], [paint, paint, carGlass, tyre], true);

  const blockMat = ctx.mats.wall.main;
  const perimeter = new Batch([box], [blockMat], true);
  const coping = new Batch([box], [ctx.mats.beam], true);
  const kerbsReal = new Batch(modelFor("iblock").geos, [ctx.mats.kerb.main, ctx.mats.kerb.main], true);
  const kerbs = new Batch([box], [ctx.mats.kerb.main], true);
  const ishape = modelFor("ishape");
  const pavers = new Batch(ishape.geos, [ctx.mats.road.main], false), paversDark = new Batch(ishape.geos, [ctx.mats.roadDark.main], false);
  // Exposed blocks on the building site: real cores on high; plain blocks (the same faces from outside) below.
  const site = new Batch(q.tier === "high" ? modelFor("concrete", 9, true).geos : [new BoxGeometry(L, H, BW)], [blockMat], true);
  const scaffold = new Batch([box], [metal], true);
  const boardMat = own(new MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 }));
  const boards = new Batch([box], [boardMat], true);

  await pause();
  // ---------- Ground: grass and earth inside the boundary wall, spreading from the first house ----------
  ground.col = LAWN.clone().multiplyScalar(0.92);
  // Just under the story's shadow floor (y 0); it takes over the shadows once the estate starts.
  ground.box((WALL.x0 + WALL.x1) / 2, -0.25, (WALL.z0 + WALL.z1) / 2, WALL.x1 - WALL.x0, 0.4, WALL.z1 - WALL.z0);

  await pause();
  // ---------- Roads: textured strips (and the real paver patch), laid outward from the first house ----------
  type Strip = { a: number; b: number; c0: number; c1: number; axis: "x" | "z"; win: Win; origin: number; y?: number };
  /** A road strip from `a` to `b` along its axis (laid in that direction), across c0–c1. */
  function strip(s: Strip) {
    const y = s.y ?? 0.6, len = Math.abs(s.b - s.a);
    roads.lay = [s.win[0], s.win[1], 0];
    const P = (al: number, cr: number) => (s.axis === "x" ? [al, y, cr] : [cr, y, al]);
    const UV = (al: number, cr: number) => [(al - s.origin) / (BAND * COL_P), (cr - s.c0) / RW];
    const T = (al: number) => Math.abs(al - s.a) / len;
    roads.quad(P(s.a, s.c0), P(s.b, s.c0), P(s.b, s.c1), P(s.a, s.c1), UV(s.a, s.c0), UV(s.b, s.c0), UV(s.b, s.c1), UV(s.a, s.c1), [T(s.a), T(s.b), T(s.b), T(s.a)]);
  }
  const R = STORY.roads, rs = (R[1] - R[0]);
  const W_PATCH: Win = [R[0], R[0] + rs * 0.3];
  const W_S1: Win = [R[0] + rs * 0.15, R[0] + rs * 0.6];
  const W_AV: Win = [R[0] + rs * 0.4, R[0] + rs * 0.8];
  const W_S2: Win = [R[0] + rs * 0.55, R[1]];
  strip({ a: PATCH[0], b: S1.x0, c0: S1.z0, c1: S1.z1, axis: "x", win: W_S1, origin: PATCH[0] });
  strip({ a: PATCH[1], b: S1.x1, c0: S1.z0, c1: S1.z1, axis: "x", win: W_S1, origin: PATCH[0] });
  strip({ a: S1.z1, b: WALL.z1 + 300, c0: AV.x0, c1: AV.x1, axis: "z", win: W_AV, origin: S1.z1, y: 0.62 });
  strip({ a: AV.x0, b: S2.x0, c0: S2.z0, c1: S2.z1, axis: "x", win: W_S2, origin: AV.x0 });
  // Under the real paver patch: the same pattern as texture, shown when the patch is too far to need geometry.
  strip({ a: 0, b: PATCH[0], c0: S1.z0, c1: S1.z1, axis: "x", win: W_PATCH, origin: PATCH[0], y: 0.5 });
  strip({ a: 0, b: PATCH[1], c0: S1.z0, c1: S1.z1, axis: "x", win: W_PATCH, origin: PATCH[0], y: 0.5 });
  // Real I-shape pavers in front of the first house, laid from the middle outward.
  const cols = Math.round((PATCH[1] - PATCH[0]) / COL_P);
  for (let c = 0; c < cols; c++) for (let r = 0; r < PAVER_ROWS; r++) {
    const x = PATCH[0] + COL_P / 2 + c * COL_P, z = S1.z0 + ROW_P / 2 + r * ROW_P;
    const isDark = c % BAND === 0 || r < 2 || r >= PAVER_ROWS - 2;
    (isDark ? paversDark : pavers).add(new Vector3(x, 0.3, z), new Quaternion(), ONE(), W_PATCH, Math.abs(x) / 50 + r / 200, 2.5, false, 0.1);
  }

  // Kerbs (interlock blocks on edge) and U-channel drains along every road edge, laid with the road.
  const lip = new Color("#a19e98"), slot = new Color("#121416");
  function edgeLine(axis: "x" | "z", a: number, b: number, edge: number, out: 1 | -1, win: Win, real = false) {
    const lo = Math.min(a, b), hi = Math.max(a, b), len = hi - lo;
    const kerbAt = edge + out * (IB.W / 2);
    const n = Math.floor(len / (IB.L + 0.08));
    for (let i = 0; i < n; i++) {
      const al = lo + (i + 0.5) * (len / n);
      const pos = axis === "x" ? new Vector3(al, IB.H / 2, kerbAt) : new Vector3(kerbAt, IB.H / 2, al);
      const order = Math.abs(al - a) / len;
      if (real) kerbsReal.add(pos, rotY(axis === "x" ? 0 : Math.PI / 2), ONE(), win, order, 2, false, 0.06);
      else kerbs.add(pos, rotY(axis === "x" ? 0 : Math.PI / 2), new Vector3(IB.L, IB.H, IB.W), win, order, 2, false, 0.06);
    }
    // Drain: two concrete lips and a dark slot, outside the kerb.
    civil.lay = [win[0], win[1], 0];
    const d0 = edge + out * IB.W, parts: [number, number, Color, number][] = [[0, 0.45, lip, 0.9], [0.45, 2.05, slot, 0.15], [2.05, 2.5, lip, 0.9]];
    for (const [u0, u1, col, y] of parts) {
      civil.col = col;
      const c0 = d0 + out * u0, c1 = d0 + out * u1;
      const P = (al: number, cr: number) => (axis === "x" ? [al, y, cr] : [cr, y, al]);
      const T = (al: number) => Math.abs(al - a) / len;
      civil.quad(P(a, c0), P(b, c0), P(b, c1), P(a, c1), [a / 7, c0 / 7], [b / 7, c0 / 7], [b / 7, c1 / 7], [a / 7, c1 / 7], [T(a), T(b), T(b), T(a)]);
    }
  }
  const K = STORY.kerbs, ks = K[1] - K[0];
  const kw = (f0: number, f1: number): Win => [K[0] + ks * f0, K[0] + ks * f1];
  edgeLine("x", PATCH[0], PATCH[1], S1.z0, -1, kw(0, 0.25), true);
  edgeLine("x", PATCH[0], PATCH[1], S1.z1, 1, kw(0, 0.25), true);
  edgeLine("x", PATCH[0], S1.x0, S1.z0, -1, kw(0.1, 0.55)); edgeLine("x", PATCH[1], S1.x1, S1.z0, -1, kw(0.1, 0.55));
  edgeLine("x", PATCH[0], S1.x0, S1.z1, 1, kw(0.1, 0.55)); edgeLine("x", PATCH[1], AV.x0, S1.z1, 1, kw(0.1, 0.55));
  edgeLine("z", S1.z1, S2.z0, AV.x0, -1, kw(0.35, 0.75)); edgeLine("z", S2.z1, WALL.z1 - 2, AV.x0, -1, kw(0.45, 0.8));
  edgeLine("z", S1.z0, WALL.z1 - 2, AV.x1, 1, kw(0.35, 0.8));
  edgeLine("x", AV.x0, S2.x0, S2.z0, -1, kw(0.55, 1)); edgeLine("x", AV.x0, S2.x0, S2.z1, 1, kw(0.55, 1));
  edgeLine("z", S1.z0, S1.z1, S1.x0, -1, kw(0.5, 0.6)); edgeLine("z", S2.z0, S2.z1, S2.x0, -1, kw(0.9, 1));

  await pause();
  // ---------- Houses ----------
  // Local frame: centred on the house, front toward +z, ground at y 0.
  function windowAt(along: number, y: number, w: number, h: number, frame: Color, isLit: boolean, mullion = true) {
    trim.col = frame;
    const f = 0.55, dz = 0.35;
    trim.box(along, y + h - f / 2, dz, w, f, 0.7); trim.box(along, y + f / 2, dz + 0.15, w + 0.6, f, 1.0);
    trim.box(along - w / 2 + f / 2, y + h / 2, dz, f, h, 0.7); trim.box(along + w / 2 - f / 2, y + h / 2, dz, f, h, 0.7);
    if (mullion) trim.box(along, y + h / 2, dz, f * 0.7, h - f, 0.6);
    (isLit ? lit : dark).box(along, y + h / 2, 0.15, w - f, h - f, 0.3);
  }
  function door(along: number, w: number, h: number) {
    trim.col = WOOD; trim.box(along, h / 2, 0.3, w, h, 0.6);
    trim.col = WHITE; trim.box(along, h + 0.4, 0.4, w + 1.2, 0.8, 0.8);
  }
  /** Hip roof (ridge along x when w ≥ d) or gable roof, wall top at h, eaves overhanging. */
  function roofOver(w: number, d: number, h: number, rise: number, kind: "hip" | "gable", col: Color, fascia: Color, wallCol: Color) {
    const over = 3, W = w / 2 + over, D = d / 2 + over, s = rise / D, y0 = h - over * s, yt = y0 + rise;
    const r = Math.max(0, W - D), P = 1.7;
    roof.col = col;
    const slope = Math.hypot(D, rise);
    if (kind === "hip") {
      roof.quad([-W, y0, D], [W, y0, D], [r, yt, 0], [-r, yt, 0], [-W / P, 0], [W / P, 0], [r / P, slope / 4], [-r / P, slope / 4]);
      roof.quad([W, y0, -D], [-W, y0, -D], [-r, yt, 0], [r, yt, 0], [W / P, 0], [-W / P, 0], [-r / P, slope / 4], [r / P, slope / 4]);
      roof.tri([-W, y0, -D], [-W, y0, D], [-r, yt, 0], [-D / P, 0], [D / P, 0], [0, slope / 4]);
      roof.tri([W, y0, D], [W, y0, -D], [r, yt, 0], [D / P, 0], [-D / P, 0], [0, slope / 4]);
    } else {
      roof.quad([-W, y0, D], [W, y0, D], [W, yt, 0], [-W, yt, 0], [-W / P, 0], [W / P, 0], [W / P, slope / 4], [-W / P, slope / 4]);
      roof.quad([W, y0, -D], [-W, y0, -D], [-W, yt, 0], [W, yt, 0], [W / P, 0], [-W / P, 0], [-W / P, slope / 4], [W / P, slope / 4]);
      plaster.col = wallCol;
      const ye = h; // gable ends: plaster triangles from the wall top to the ridge
      for (const sx of [-1, 1]) plaster.tri([sx * w / 2, ye, d / 2], [sx * w / 2, ye, -d / 2], [sx * w / 2, yt, 0], [d / 2 / 7, ye / 7], [-d / 2 / 7, ye / 7], [0, yt / 7], 0, 0, 0, [sx, 0, 0]);
    }
    trim.col = fascia;
    trim.box(0, y0 - 0.5, D, 2 * W, 1.3, 0.4); trim.box(0, y0 - 0.5, -D, 2 * W, 1.3, 0.4);
    if (kind === "hip") { trim.box(-W, y0 - 0.5, 0, 0.4, 1.3, 2 * D); trim.box(W, y0 - 0.5, 0, 0.4, 1.3, 2 * D); }
    return yt;
  }
  type Timing = { s: number; e: number };
  const part = (t: Timing, a: number, b: number, baseY = 0, drop = 0): Grow => [t.s + (t.e - t.s) * a, t.s + (t.e - t.s) * b, baseY, drop];

  /** Windows on all four faces of a storey (front skips the door). */
  function storeyWindows(w: number, d: number, y: number, t: Timing, frame: Color, skip: number[] = []) {
    const n = Math.max(1, Math.floor(w / 15)), ww = 7, wh = 9;
    setGrow(part(t, 0.45, 0.7, y + 6));
    face(0, d / 2);
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); if (skip.some((sx) => Math.abs(sx - x) < 6)) continue; windowAt(x, y + 6, ww, wh, frame, rnd() < 0.65); }
    face(Math.PI, d / 2);
    for (let i = 0; i < Math.max(1, n - 1); i++) windowAt(-w / 2 + (w / Math.max(1, n - 1)) * (i + 0.5), y + 7, ww - 1.5, wh - 2, frame, rnd() < 0.4);
    for (const a of [Math.PI / 2, -Math.PI / 2]) { face(a, w / 2); windowAt(d > 30 ? -d / 5 : 0, y + 6, ww, wh, frame, rnd() < 0.5); if (d > 30) windowAt(d / 5, y + 6, ww - 2, wh, frame, rnd() < 0.5); }
    reset();
  }

  function bungalow(t: Timing, wallCol: Color, roofCol: Color) {
    const w = 50, d = 32, h = 24;
    setGrow(part(t, 0, 0.5)); plaster.col = wallCol;
    plaster.box(0, h / 2, 0, w, h, d);
    plaster.col = YARD.clone().multiplyScalar(1.1); plaster.box(0, 0.5, d / 2 + 4, 20, 1, 8); // porch step
    setGrow(part(t, 0.25, 0.55)); plaster.col = wallCol;
    for (const x of [-8.5, 8.5]) plaster.box(x, 10.5, d / 2 + 7, 1.6, 19, 1.6);
    plaster.box(0, 20.6, d / 2 + 4, 21, 1.4, 9);
    storeyWindows(w, d, 0, t, pick([WHITE, BRONZE]), [0]);
    setGrow(part(t, 0.45, 0.7, 0)); face(0, d / 2); door(0, 6, 15); reset();
    setGrow(part(t, 0.6, 0.9, 0, 10));
    roofOver(w, d, h, 11, "hip", roofCol, WHITE, wallCol);
    return { w, d };
  }
  function duplex(t: Timing, wallCol: Color, roofCol: Color) {
    const w = 46, d = 32, s = 23;
    setGrow(part(t, 0, 0.32)); plaster.col = wallCol; plaster.box(0, s / 2, 0, w, s, d);
    setGrow(part(t, 0.25, 0.55, s)); plaster.box(0, s * 1.5, 0, w, s, d);
    trim.col = WHITE; trim.box(0, s + 0.6, 0, w + 0.8, 1.2, d + 0.8);
    // Balcony over the entrance: slab, railing posts and a top rail.
    setGrow(part(t, 0.4, 0.62, s)); plaster.col = WHITE; plaster.box(0, s + 0.5, d / 2 + 4.5, 20, 1.2, 9);
    trim.col = METAL;
    for (let i = 0; i <= 10; i++) trim.box(-10 + i * 2, s + 4, d / 2 + 8.8, 0.3, 6, 0.3);
    trim.box(0, s + 7, d / 2 + 8.8, 20.4, 0.5, 0.5);
    storeyWindows(w, d, 0, t, BRONZE, [0]);
    storeyWindows(w, d, s, t, BRONZE, [0]);
    setGrow(part(t, 0.45, 0.7, 0)); face(0, d / 2); door(0, 6, 15); trim.col = BRONZE; trim.box(0, s + 7.5, 0.3, 9, 14, 0.5); lit.box(0, s + 7.5, 0.2, 7.4, 12.4, 0.3); reset();
    setGrow(part(t, 0.62, 0.9, 0, 10));
    roofOver(w, d, 2 * s, 10, "gable", roofCol, WHITE, wallCol);
    return { w, d };
  }
  function terrace(t: Timing, wallCol: Color, roofCol: Color) {
    const w = 86, d = 30, h = 24, units = 4, uw = w / units;
    setGrow(part(t, 0, 0.5)); plaster.col = wallCol; plaster.box(0, h / 2, 0, w, h, d);
    trim.col = WHITE;
    for (let i = 1; i < units; i++) trim.box(-w / 2 + i * uw, h / 2, d / 2 + 0.6, 1.2, h, 1.2);
    setGrow(part(t, 0.45, 0.7, 0)); face(0, d / 2);
    for (let i = 0; i < units; i++) { const x = -w / 2 + uw * (i + 0.5); door(x - 5, 5.5, 14); windowAt(x + 4.5, 6, 7, 9, BRONZE, rnd() < 0.7); }
    face(Math.PI, d / 2);
    for (let i = 0; i < units; i++) windowAt(-w / 2 + uw * (i + 0.5), 7, 6, 7, BRONZE, rnd() < 0.5);
    reset();
    setGrow(part(t, 0.6, 0.9, 0, 10));
    roofOver(w, d, h, 10, "hip", roofCol, WHITE, wallCol);
    return { w, d };
  }

  /** A walled plot: yard, lawn, a rendered boundary wall with a sliding gate, the house. */
  function plot(x: number, z: number, facing: 1 | -1, kind: "bungalow" | "duplex" | "terrace" | "site", t: Timing) {
    const rot = facing === 1 ? 0 : Math.PI;
    place(x, z, rot);
    const wallCol = pick(PLASTER), roofCol = pick(ROOFS);
    const hx = kind === "terrace" ? 47 : PLOT.hx, hz = PLOT.hz;
    // Yard and lawn: in as the walls start.
    setGrow(part(t, 0, 0.05));
    plaster.col = YARD; plaster.box(0, 0.12, 0, hx * 2 - 2, 0.24, hz * 2 - 2);
    plaster.col = LAWN; plaster.box(hx - 14, 0.32, hz - 6, 22, 0.3, 9);
    // Plot wall: rendered, coping on top, a gate opening for the car.
    const fh = 7, ft = 1.2, gx = -14, gw = 18, fcol = wallCol.clone().multiplyScalar(0.9);
    setGrow(part(t, 0.1, 0.5)); plaster.col = fcol;
    plaster.box(-hx + ft / 2, fh / 2, 0, ft, fh, hz * 2); plaster.box(hx - ft / 2, fh / 2, 0, ft, fh, hz * 2);
    plaster.box(0, fh / 2, -hz + ft / 2, hx * 2, fh, ft);
    const g0 = gx - gw / 2, g1 = gx + gw / 2;
    plaster.box((-hx + g0) / 2, fh / 2, hz - ft / 2, g0 + hx, fh, ft); plaster.box((g1 + hx) / 2, fh / 2, hz - ft / 2, hx - g1, fh, ft);
    plaster.col = WHITE; for (const px of [g0 - 0.8, g1 + 0.8]) plaster.box(px, fh / 2 + 0.6, hz - ft / 2, 1.8, fh + 1.2, 1.8);
    setGrow(part(t, 0.4, 0.6, 0)); trim.col = METAL;
    trim.box(gx, fh - 0.3, hz - ft / 2, gw, 0.5, 0.4); trim.box(gx, 0.6, hz - ft / 2, gw, 0.5, 0.4);
    for (let i = 0; i <= 12; i++) trim.box(g0 + (gw / 12) * i, fh / 2, hz - ft / 2, 0.3, fh - 0.4, 0.3);
    // The house, toward the back of the plot and off to one side (room for the car by the gate).
    const shift = kind === "terrace" ? 0 : 8, hxw = x + shift * facing, hzw = z - facing * 5;
    place(hxw, hzw, rot);
    let size = { w: 0, d: 0 };
    if (kind === "bungalow") size = bungalow(t, wallCol, roofCol);
    else if (kind === "duplex") size = duplex(t, wallCol, roofCol);
    else if (kind === "terrace") size = terrace(t, wallCol, roofCol);
    if (size.w) ctx.footprint(hxw, hzw, size.w * 1.25, size.d * 1.35, [t.s, t.e]);
    // A car in most driveways, a palm or a shade tree by the wall.
    const local = (lx: number, lz: number) => new Vector3(x + lx * facing, 0, z + lz * facing);
    if (kind !== "terrace" && rnd() < 0.7 * tierScale + 0.2) {
      const it = cars.add(local(-19.5, hz - 10), rotY(rot + (rnd() - 0.5) * 0.08), ONE(), [t.s + (t.e - t.s) * 0.7, t.e], 0, 0, true, 1);
      it.c = pick(CARS);
    }
    if (rnd() < 0.8 * tierScale + 0.15) {
      const at = local(hx - 6, hz - 6);
      if (rnd() < 0.6) palms.add(at, rotY(rnd() * 6).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.06)), new Vector3(1, 0.8 + rnd() * 0.4, 1), STORY.green, rnd(), 0, true, 0.3);
      else trees.add(at, rotY(rnd() * 6), new Vector3().setScalar(0.85 + rnd() * 0.3), STORY.green, rnd(), 0, true, 0.3);
    }
  }

  /** The building still going up: exposed hollow blocks, columns, scaffolding, a stack of blocks. */
  function buildingSite(x: number, z: number, facing: 1 | -1, t: Timing) {
    const cz = z - facing * 5, win: Win = [t.s, t.e];
    const nx = 12, nz = 8, courses = 16, HXs = nx * L, HZs = nz * L;
    const front = [{ span: [x - 3.9, x + 3.9] as [number, number], c: [0, 8] as [number, number] }, { span: [x - 17.6, x - 9.8] as [number, number], c: [4, 7] as [number, number] }, { span: [x + 9.8, x + 17.6] as [number, number], c: [4, 7] as [number, number] }, { span: [x - 30, x + 30] as [number, number], c: [13, 15] as [number, number] }];
    ctx.walls(site, { cx: x, cz, nx, nz, courses, win, drop: 3, dur: 0.05, ...(facing === 1 ? { front } : { back: front }), right: [{ span: [cz - 30, cz + 30], c: [12, 15] }], left: [{ span: [cz - 3.9, cz + 3.9], c: [4, 7] }] });
    // Columns at the corners, rising above the blocks with starter bars.
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = x + sx * (HXs / 2 - 1.2), pz = cz + sz * (HZs / 2 - 1.2);
      coping.add(new Vector3(px, courses * H / 2 + 2, pz), new Quaternion(), new Vector3(2.6, courses * H + 4, 2.6), win, 0.4, 0, true, 0.6);
      for (const o of [-0.6, 0.6]) scaffold.add(new Vector3(px + o, courses * H + 6, pz + o), new Quaternion(), new Vector3(0.15, 4, 0.15), win, 0.9, 0, true, 0.1);
    }
    // Scaffold: standards, ledgers and boards along the street face.
    const sf = cz + facing * (HZs / 2 + 3);
    for (let i = 0; i <= 6; i++) scaffold.add(new Vector3(x - HXs / 2 + (HXs / 6) * i, 17, sf), new Quaternion(), new Vector3(0.3, 34, 0.3), win, 0.35 + i / 30, 0, true, 0.3);
    for (const y of [12, 24]) {
      scaffold.add(new Vector3(x, y, sf), new Quaternion(), new Vector3(HXs + 1, 0.3, 0.3), win, 0.5, 0, true, 0.3);
      boards.add(new Vector3(x, y + 0.3, sf - facing * 1.4), new Quaternion(), new Vector3(HXs - 2, 0.35, 2.6), win, 0.55, 2, false, 0.3);
    }
    // A pallet stack of hollow blocks waiting by the gate.
    const bx = x - facing * 22, bz = z + facing * 20;
    for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
      site.add(new Vector3(bx + (i - 1) * L, k * H + H / 2 + 0.4, bz + (j - 0.5) * BW), new Quaternion(), ONE(), win, 0.2 + k / 20, 3, false, 0.2);
    boards.add(new Vector3(bx, 0.2, bz), new Quaternion(), new Vector3(L * 3 + 0.6, 0.4, BW * 2 + 0.6), win, 0.15, 0, true, 0.2);
    // Its yard: bare earth, no wall yet.
    plaster.place(x, z, 0); plaster.grow = [t.s, t.s + 0.002, 0, 0]; plaster.col = new Color("#7a6a52");
    plaster.box(0, 0.1, 0, PLOT.hx * 2, 0.2, PLOT.hz * 2);
  }

  await pause();
  // ---------- The first house: trusses, render, windows, door and a long-span sheet roof ----------
  {
    const f = ctx.first, oX = f.HX / 2, oZ = f.HZ / 2, th = 0.4, top = f.top + 0.3;
    place(0, f.cz, 0);
    const wallCol = new Color("#e8dcc2");
    plaster.col = wallCol;
    const P = STORY.plaster;
    type Hole = [number, number, number, number]; // along0, along1, y0, y1
    /** Render panels on one face, around its openings (as laid in the block walls). */
    const panels = (along0: number, along1: number, holes: Hole[], put: (a: number, y: number, len: number, hgt: number) => void) => {
      const cuts = [...new Set([along0, along1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((v) => v >= along0 && v <= along1).sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) {
        const a0 = cuts[i], a1 = cuts[i + 1], mid = (a0 + a1) / 2;
        const ys = [0, top, ...holes.filter((h) => mid > h[0] && mid < h[1]).flatMap((h) => [h[2], h[3]])].sort((a, b) => a - b);
        for (let k = 0; k < ys.length - 1; k += 2) if (ys[k + 1] - ys[k] > 0.05) put(mid, (ys[k] + ys[k + 1]) / 2, a1 - a0, ys[k + 1] - ys[k]);
      }
    };
    plaster.grow = [P[0], P[1], 0, 0];
    const doorH = 9 * H, winY: [number, number] = [4 * H, 8 * H];
    panels(-oX - th, oX + th, [[-3.9, 3.9, 0, doorH], [-17.6, -9.8, ...winY], [9.8, 17.6, ...winY]], (a, y, len, hgt) => plaster.box(a, y, oZ + th / 2, len, hgt, th));
    panels(-oX - th, oX + th, [[-3.9, 3.9, ...winY]], (a, y, len, hgt) => plaster.box(a, y, -oZ - th / 2, len, hgt, th));
    for (const sx of [-1, 1]) panels(-oZ, oZ, [[-3.9, 3.9, ...winY]], (a, y, len, hgt) => plaster.box(sx * (oX + th / 2), y, a, th, hgt, len));
    // Window frames and glass in the openings, and the door.
    const Wd = STORY.windows;
    setGrow([Wd[0], Wd[1], winY[0], 0]);
    face(0, oZ - 0.2); windowAt(-13.7, winY[0], 7.8, winY[1] - winY[0], WHITE, true); windowAt(13.7, winY[0], 7.8, winY[1] - winY[0], WHITE, true);
    face(Math.PI, oZ - 0.2); windowAt(0, winY[0], 7.8, winY[1] - winY[0], WHITE, false);
    face(Math.PI / 2, oX - 0.2); windowAt(0, winY[0], 7.8, winY[1] - winY[0], WHITE, true);
    face(-Math.PI / 2, oX - 0.2); windowAt(0, winY[0], 7.8, winY[1] - winY[0], WHITE, false);
    setGrow([Wd[0] + 0.005, Wd[1], 0, 0]);
    face(0, oZ - 0.5); door(0, 7.8, doorH);
    reset();
    // Timber trusses straight onto the block walls (no slab), lowered on one by one before the render.
    {
      const d = f.HZ + 0.8, w = f.HX + 0.8, over = 3, D = d / 2 + over, rise = 9, sl = rise / D, yt = top - over * sl + rise, r = w / 2 + over - D;
      const Tw = STORY.trusses, n = 11, timber = new Color("#9a7348");
      trim.col = timber;
      for (let i = 0; i < n; i++) {
        const x = -f.HX / 2 + 2.5 + (i * (f.HX - 5)) / (n - 1), apex = yt - Math.max(0, Math.abs(x) - r) * sl - 0.7;
        const t0 = Tw[0] + ((Tw[1] - Tw[0]) * 0.75 * i) / n;
        setGrow([t0, t0 + (Tw[1] - Tw[0]) * 0.25, 0, 7]);
        trim.box(x, top + 0.3, 0, 0.5, 0.6, f.HZ);
        for (const sz of [-1, 1]) trim.strut([x, top + 0.3, sz * (f.HZ / 2)], [x, apex, 0], 0.55);
        trim.strut([x, top + 0.3, 0], [x, apex, 0], 0.45);
        for (const sz of [-1, 1]) trim.strut([x, top + 0.3, sz * f.HZ * 0.22], [x, apex - (apex - top) * 0.45, sz * f.HZ * 0.06], 0.35);
      }
      setGrow([Tw[1] - 0.01, Tw[1], top, 4]);
      for (const zz of [-10, -4, 4, 10]) trim.box(0, top + 0.3 + (rise - over * sl) * (1 - Math.abs(zz) / (f.HZ / 2)) * 0.9, zz, Math.min(f.HX, 2 * r + Math.abs(zz) * 2), 0.45, 0.6);
    }
    setGrow([STORY.roof[0], STORY.roof[1], 0, 9]);
    firstRidge = roofOver(f.HX + 0.8, f.HZ + 0.8, top, 9, "hip", new Color("#7a3527"), WHITE, wallCol);
  }

  await pause();
  // ---------- Plots: four rows on two streets, filled near to far up to the tier's budget ----------
  type Spot = { x: number; z: number; facing: 1 | -1; kind: "bungalow" | "duplex" | "terrace" | "site" };
  const spots: Spot[] = [];
  const kinds: Record<string, Spot["kind"]> = { "A-200": "bungalow", "A-100": "duplex", A100: "bungalow", A200: "duplex", "B-200": "duplex", "B-100": "bungalow", B0: "duplex", B100: "site", B200: "bungalow", "C-200": "bungalow", "C-100": "terrace", C0: "duplex", C100: "bungalow", C200: "duplex", "D-200": "duplex", "D-100": "bungalow", D0: "terrace", D100: "duplex" };
  for (const [row, z, facing] of [["A", 0, 1], ["B", ROW_B, -1], ["C", ROW_C, 1], ["D", ROW_D, -1]] as const) for (const x of [-200, -100, 0, 100, 200]) {
    const k = kinds[`${row}${x}`];
    if (k) spots.push({ x, z, facing, kind: k });
  }
  spots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const built = spots.filter((s, i) => i < maxPlots || s.kind === "site");
  const Hm = STORY.homes, hspan = Hm[1] - Hm[0];
  for (const [i, s] of built.entries()) {
    const s0 = Hm[0] + (i / Math.max(1, built.length - 1)) * hspan * 0.62;
    const t = { s: s0, e: s0 + hspan * 0.38 };
    if (s.kind === "site") buildingSite(s.x, s.z, s.facing, t);
    else plot(s.x, s.z, s.facing, s.kind, t);
    if (i % 3 === 2) await pause();
  }
  // Empty plots on lower tiers: lawn, waiting.
  for (const s of spots.filter((s) => !built.includes(s))) { plaster.place(s.x, s.z, 0); plaster.grow = [Hm[0], Hm[0] + 0.01, 0, 0]; plaster.col = LAWN.clone().multiplyScalar(1.1); plaster.box(0, 0.2, 0, PLOT.hx * 2 - 6, 0.3, PLOT.hz * 2 - 6); }
  // A small park by the gate (row D, east end): lawn and shade trees.
  plaster.place(200, ROW_D, 0); plaster.grow = [Hm[1] - 0.02, Hm[1], 0, 0]; plaster.col = LAWN.clone().multiplyScalar(1.15);
  plaster.box(0, 0.25, 0, PLOT.hx * 2, 0.4, PLOT.hz * 2);
  for (let i = 0; i < Math.round(6 * tierScale) + 1; i++) trees.add(new Vector3(200 + (rnd() - 0.5) * 60, 0, ROW_D + (rnd() - 0.5) * 44), rotY(rnd() * 6), new Vector3().setScalar(0.9 + rnd() * 0.4), STORY.green, rnd(), 0, true, 0.3);

  await pause();
  // ---------- Boundary wall (exposed hollow blocks, coping, piers), gatehouse and gate ----------
  const Wl = STORY.wall, courses = 9, wallH = courses * H;
  const runs: [number, number, number, number][] = [ // x0, z0, x1, z1, laid from the gate round
    [GATE[0], WALL.z1, WALL.x0, WALL.z1], [WALL.x0, WALL.z1, WALL.x0, WALL.z0], [WALL.x0, WALL.z0, WALL.x1, WALL.z0], [WALL.x1, WALL.z0, WALL.x1, WALL.z1], [WALL.x1, WALL.z1, GATE[1], WALL.z1],
  ];
  const total = runs.reduce((a, [x0, z0, x1, z1]) => a + Math.hypot(x1 - x0, z1 - z0), 0);
  let done = 0;
  for (const [x0, z0, x1, z1] of runs) {
    const len = Math.hypot(x1 - x0, z1 - z0), alongX = z0 === z1, dir = alongX ? Math.sign(x1 - x0) : Math.sign(z1 - z0);
    const n = Math.floor(len / L);
    for (let c = 0; c < courses; c++) for (let i = 0; i < n; i++) {
      const off = c % 2 ? L / 2 : 0, a = i * L + L / 2 + off;
      if (a + L / 2 > len) continue;
      const pos = alongX ? new Vector3(x0 + dir * a, c * H + H / 2, z0) : new Vector3(x0, c * H + H / 2, z0 + dir * a);
      perimeter.add(pos, rotY(alongX ? 0 : Math.PI / 2), new Vector3(L * 0.985, H * 0.975, BW), Wl, ((done + a) / total) * 0.8 + c / courses * 0.2, 4, false, 0.03);
    }
    // Piers every ~10 blocks and a coping along the top.
    for (let a = 0; a <= len; a += L * 10) {
      const pos = alongX ? new Vector3(x0 + dir * a, wallH / 2 + 0.5, z0) : new Vector3(x0, wallH / 2 + 0.5, z0 + dir * a);
      coping.add(pos, new Quaternion(), new Vector3(3.2, wallH + 1, 3.2), [Wl[0] + 0.02, Wl[1]], (done + a) / total, 3, false, 0.1);
    }
    const mid = alongX ? new Vector3((x0 + x1) / 2, wallH + 0.4, z0) : new Vector3(x0, wallH + 0.4, (z0 + z1) / 2);
    coping.add(mid, new Quaternion(), alongX ? new Vector3(len, 0.8, BW + 0.6) : new Vector3(BW + 0.6, 0.8, len), [Wl[0] + 0.03, Wl[1]], done / total, 2, false, 0.3);
    done += len;
  }
  {
    // Gatehouse inside the gate, east of the avenue; sliding gate in two leaves, a barrier arm.
    const t: Timing = { s: Wl[0] + 0.01, e: Wl[1] };
    const gx = AV.x1 + 22, gz = WALL.z1 - 20, col = new Color("#e3d7bd");
    place(gx, gz, -Math.PI / 2); // faces the avenue (−x)
    setGrow(part(t, 0, 0.5)); plaster.col = col; plaster.box(0, 11, 0, 26, 22, 20);
    setGrow(part(t, 0.3, 0.6, 22)); plaster.col = WHITE; plaster.box(0, 22.6, 0, 29, 1.2, 23); plaster.box(0, 24, 11, 29, 2, 1); plaster.box(0, 24, -11, 29, 2, 1); plaster.box(14, 24, 0, 1, 2, 23); plaster.box(-14, 24, 0, 1, 2, 23);
    setGrow(part(t, 0.45, 0.7, 6)); face(0, 10); windowAt(-5, 7, 11, 9, BRONZE, true); door(7, 5.5, 15); reset();
    face(Math.PI / 2, 13); windowAt(0, 7, 8, 9, BRONZE, true); reset();
    place(0, 0, 0);
    setGrow(part(t, 0.5, 0.85, 0)); trim.col = METAL;
    const gw = (GATE[1] - GATE[0]) / 2, gh = 15, z = WALL.z1;
    for (const [g0, shift] of [[GATE[0], -gw * 0.55], [GATE[0] + gw, gw * 0.55]] as const) { // half open
      const cx = g0 + gw / 2 + shift;
      trim.box(cx, gh, z + 1.6, gw, 0.6, 0.5); trim.box(cx, 1, z + 1.6, gw, 0.6, 0.5);
      for (let i = 0; i <= 16; i++) trim.box(cx - gw / 2 + (gw / 16) * i, gh / 2 + 0.5, z + 1.6, 0.35, gh - 0.4, 0.35);
    }
    trim.col = new Color("#d8d5ce"); trim.box(AV.x1 - 1, 5, z - 30, 1.6, 10, 1.6);
    for (let i = 0; i < 6; i++) { trim.col = i % 2 ? new Color("#b3261e") : WHITE; trim.box(AV.x1 - 3.5 - i * 3, 9, z - 30, 3, 0.8, 0.8); }
  }

  await pause();
  // ---------- Street lights and avenue palms ----------
  const lampEvery = q.tier === "high" ? 52 : q.tier === "medium" ? 78 : 104;
  const lamp = (x: number, z: number, angle: number, order: number, win: Win = STORY.green, y = 0) => {
    lamps.add(new Vector3(x, y, z), rotY(angle), ONE(), win, order, 0, true, 0.2);
    lampHeads.push(new Vector3(x + Math.cos(angle) * 5.2, y + 22.8, z - Math.sin(angle) * 5.2));
  };
  let side = 0;
  for (let x = S1.x0 + 20; x < AV.x0 - 10; x += lampEvery) { const up = side++ % 2 === 0; lamp(x, up ? S1.z0 - 4.5 : S1.z1 + 4.5, up ? -Math.PI / 2 : Math.PI / 2, (x - S1.x0) / 600); }
  for (let x = S2.x0 + 46; x < AV.x0 - 10; x += lampEvery) { const up = side++ % 2 === 0; lamp(x, up ? S2.z0 - 4.5 : S2.z1 + 4.5, up ? -Math.PI / 2 : Math.PI / 2, 0.3 + (x - S2.x0) / 900); }
  for (let z = S1.z1 + 30; z < WALL.z1 - 10; z += lampEvery) lamp(AV.x1 + 4.5, z, Math.PI, 0.5 + z / 900);
  for (let z = S1.z1 + 16; z < WALL.z1 - 30; z += 34 / tierScale) palms.add(new Vector3(AV.x0 - 7, 0, z + (rnd() - 0.5) * 6), rotY(rnd() * 6), new Vector3(1, 0.85 + rnd() * 0.3, 1), STORY.green, 0.2 + z / 700, 0, true, 0.3);
  // A few cars on the streets.
  for (const [x, z, a] of [[-150, S1.z0 + 9, 0], [120, S1.z1 - 9, Math.PI], [AV.x0 + 9, 150, Math.PI / 2], [-60, S2.z0 + 9, 0], [AV.x1 - 9, WALL.z1 + 60, -Math.PI / 2]] as const) {
    if (rnd() > 0.45 + tierScale * 0.5) continue;
    cars.add(new Vector3(x, 0, z), rotY(a), ONE(), STORY.green, rnd(), 0, true, 0.3).c = pick(CARS);
  }

  await quiet(); // turning the buffers into GPU geometry is the heaviest slice
  // ---------- Mount ----------
  const meshes: Mesh[] = [];
  const mesh = (b: Builder, m: Material, cast = true, receive = true) => {
    if (!b.count) return undefined;
    const me = new Mesh(b.build(), m);
    me.castShadow = cast; me.receiveShadow = receive; me.frustumCulled = false;
    if (cast) me.customDepthMaterial = depth();
    world.add(me);
    meshes.push(me);
    return me;
  };
  // The city beyond the gate shares these buffers and batches.
  const city = await buildCity({
    q, own, world, uP, uR, rnd, tierScale, lamp, blockMat, wallBlockMat: ctx.mats.lebanese.main, carColours: CARS, mount: mesh, wallMats: ctx.mats.wall,
    b: { ground },
    mats: { plaster: plasterMat, roof: roofMat, trim: trimMat, lit: glassLit, dark: glassDark, road: roadMat },
    batches: { cars, trees, palms, site, lamps },
  });
  mesh(ground, groundMat, false, true); mesh(roads, roadMat, false); mesh(civil, civilMat, false);
  mesh(plaster, plasterMat); mesh(roof, roofMat); mesh(trim, trimMat); mesh(lit, glassLit, false); mesh(dark, glassDark, false);
  const own_ = [pavers, paversDark, kerbsReal, kerbs, site, scaffold, boards, perimeter, coping, lamps, palms, trees, cars];
  own_.forEach((b) => b.mount(world, b === perimeter || b === site ? 0.07 : 0, b === cars ? [0, 1] : [0]));
  const batches = [...own_, ...city.batches];
  // Below the high tier small props cast no shadows (their contact with the ground still reads).
  if (q.tier !== "high") for (const b of [lamps, palms, trees, cars, kerbs, kerbsReal, scaffold, boards]) b.meshes.forEach((m) => (m.castShadow = false));

  // Dusk: lamp glow (additive sprites, alpha untouched) and pools of light on the road.
  const glowTex = radial([[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,230,190,0.55)"], [1, "rgba(255,200,140,0)"]]);
  const add = { blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, transparent: true, depthWrite: false, toneMapped: false } as const;
  const gpos = new Float32Array(lampHeads.length * 3);
  lampHeads.forEach((v, i) => gpos.set([v.x, v.y - 0.4, v.z], i * 3));
  const gg = new BufferGeometry(); gg.setAttribute("position", new Float32BufferAttribute(gpos, 3));
  const glow = new Points(gg, new PointsMaterial({ size: 14, map: glowTex, color: 0xffc98a, opacity: 0, ...add }));
  glow.frustumCulled = false;
  world.add(glow);
  const pools = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glowTex, color: 0xffb066, opacity: 0, ...add }), lampHeads.length);
  const pm = new Matrix4();
  lampHeads.forEach((v, i) => pools.setMatrixAt(i, pm.compose(new Vector3(v.x, 0.75, v.z), new Quaternion(), new Vector3(34, 1, 34))));
  pools.frustumCulled = false;
  world.add(pools);

  return {
    batches,
    /** Radius within which the ground is fully opaque (its edge feathers out beyond). */
    opaqueRadius: () => uR.value * 0.55,
    /** First house's roof ridge height (the hand-off block lifts off above it). */
    ridge: firstRidge,
    update(p: number) {
      uP.value = p;
      // Ground spreads with the homes: under the first compound as it is paved, then out to the wall.
      // and on across the city.
      uR.value = smooth(span(p, [STORY.ground[0], Hm[0]])) * 140 + smooth(span(p, [Hm[0], Hm[1] + 0.04])) * 1400 + smooth(span(p, [STORY.city[0] - 0.03, STORY.city[0] + 0.12])) * 3000;
      batches.forEach((b) => b.update(Math.max(0, p)));
      // City shots: the paver patch is a few pixels wide; its texture underneath stands in.
      const far = p > 0.665 && p < 0.905;
      for (const b of [pavers, paversDark]) b.meshes.forEach((m) => (m.visible = !far && m.count > 0));
      city.update(p);
    },
    /** 0–1 dusk: windows and lamps on. */
    dusk(d: number, fade: number) {
      glassLit.emissiveIntensity = 1.6 * d;
      city.dusk(d);
      lampHead.emissiveIntensity = 4 * d;
      (glow.material as PointsMaterial).opacity = 0.9 * d * fade;
      (pools.material as MeshBasicMaterial).opacity = 0.32 * d * fade;
      glow.visible = pools.visible = d * fade > 0.002;
    },
    textures: [road.map, road.bump, ...city.textures] as Texture[],
    truck: city.truckPos,
    anchors: city.anchors,
  };
}
