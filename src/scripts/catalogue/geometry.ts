// Faithful port of the owner's "block catalogue.html" geometry, materials and
// sculpture poses (Three r128 → r186). Scene units: 1 unit ≈ 115 mm; the 9-inch
// hollow block is 3.9 × 1.9 × 1.9. Do not reshape these profiles without the owner.
import {
  CanvasTexture, Color, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Path,
  RepeatWrapping, SRGBColorSpace, Shape, Vector2, type BufferGeometry, type Texture,
} from "three";
import type { ModelType } from "../../data/products";
import { PAVERS, type Pt } from "../../data/outlines";
import { paintTextures, TEXTURE_KEYS, TEXTURE_SPEC, type TextureKey } from "./texture-recipes";
// Inlined (a blob, no request): as a separate file it queued behind the hero video download
// on slow links and held the 3D scenes back for 15–20 s.
import TexturesWorker from "./textures.worker.ts?worker&inline";

// ---------- Procedural textures ----------
// Painted off the main thread (worker + OffscreenCanvas); call loadTextures() first.
let tex: Record<TextureKey, Texture> | undefined;
let loading: Promise<void> | undefined;
function wrap(img: ImageBitmap | HTMLCanvasElement, key: TextureKey): Texture {
  // Bitmaps are copied to a canvas (a few fast draws): every 3D canvas on the page
  // can then upload the same texture safely.
  let c = img as HTMLCanvasElement;
  if (!(img instanceof HTMLCanvasElement)) {
    c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d")!.drawImage(img, 0, 0);
    img.close();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.setScalar(TEXTURE_SPEC[key].repeat);
  t.anisotropy = 8;
  if (TEXTURE_SPEC[key].srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export function loadTextures(): Promise<void> {
  if (tex) return Promise.resolve();
  return (loading ??= new Promise<void>((resolve) => {
    const fallback = () => {
      const out = paintTextures((n) => { const c = document.createElement("canvas"); c.width = c.height = n; return [c, c.getContext("2d")!]; });
      tex = Object.fromEntries(TEXTURE_KEYS.map((k) => [k, wrap(out[k] as HTMLCanvasElement, k)])) as Record<TextureKey, Texture>;
      resolve();
    };
    const paint = () => {
      if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return fallback();
      try {
        const worker = new TexturesWorker();
        worker.onmessage = (e: MessageEvent<ImageBitmap[]>) => {
          tex = Object.fromEntries(TEXTURE_KEYS.map((k, i) => [k, wrap(e.data[i], k)])) as Record<TextureKey, Texture>;
          worker.terminate();
          resolve();
        };
        worker.onerror = () => { worker.terminate(); fallback(); };
        worker.postMessage(0);
      } catch { fallback(); }
    };
    // Baked: the same recipes painted once ahead of time (scripts/bake-textures.mjs), lossless,
    // so the pixels are the same. Loading them takes a fraction of a second; painting them here
    // took seconds and held the story back on a first visit. Painting stays as the fallback.
    Promise.all(TEXTURE_KEYS.map(async (k) => {
      const res = await fetch(`/textures/${k}.webp`);
      if (!res.ok) throw new Error(`${k}: ${res.status}`);
      return createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    })).then((maps) => {
      tex = Object.fromEntries(TEXTURE_KEYS.map((k, i) => [k, wrap(maps[i], k)])) as Record<TextureKey, Texture>;
      resolve();
    }, paint);
  }));
}
function textures() {
  if (!tex) throw new Error("Call loadTextures() before building materials.");
  return tex;
}

// ---------- Materials ----------
// `norm` is the average (sRGB) brightness of the texture, so a picked colour reads true.
const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function tint(mat: MeshStandardMaterial, hex: string, norm: number) {
  const c = new Color(hex), n = srgbToLinear(norm);
  mat.color.setRGB(c.r / n, c.g / n, c.b / n);
}
// Concrete look (continuous-3d edition): high roughness with a roughness map from the same
// grain as the bump, a low dielectric specular, and per-family character so the three hollow
// blocks read apart: standard concrete mid grey; stone-dust darker, warmer and coarser;
// Lebanese paler and finer. Low tier: plain standard materials, no roughness map.
const look = { physical: true, bevel: true };
export function setMaterialQuality(q: { physical: boolean; bevel: boolean }) { look.physical = q.physical; look.bevel = q.bevel; }
type Params = { color?: number; map?: Texture; bumpMap?: Texture; bumpScale: number; roughness: number; roughnessMap?: Texture };
function concreteMaterial(p: Params): MeshStandardMaterial {
  if (!look.physical) return new MeshStandardMaterial({ color: p.color, map: p.map, bumpMap: p.bumpMap, bumpScale: p.bumpScale, roughness: 1 });
  return new MeshPhysicalMaterial({ ...p, metalness: 0, specularIntensity: 0.35, ior: 1.5 });
}
export interface ProductMaterials { main: MeshStandardMaterial; base?: MeshStandardMaterial; norm?: number }
export function materialsFor(type: ModelType, colour?: string): ProductMaterials {
  const t = textures();
  if (type === "concrete")
    return { main: concreteMaterial({ color: 0xa8a8a6, map: t.concrete, bumpMap: t.concreteBump, bumpScale: 1.6, roughness: 0.94, roughnessMap: t.rough }) };
  if (type === "lebanese")
    return { main: concreteMaterial({ color: 0xb8b2a6, map: t.concrete, bumpMap: t.concreteBump, bumpScale: 0.9, roughness: 0.86, roughnessMap: t.rough }) };
  if (type === "stone")
    return { main: concreteMaterial({ color: 0x8a857c, map: t.stone, bumpMap: t.stone, bumpScale: 1.9, roughness: 0.98, roughnessMap: t.rough }) };
  if (type === "iblock") {
    const main = concreteMaterial({ map: t.concrete, bumpMap: t.concreteBump, bumpScale: 1.6, roughness: 0.92, roughnessMap: t.rough });
    tint(main, colour ?? "#555a5f", 0.76);
    return { main, norm: 0.76 };
  }
  if (type === "quad") {
    const main = concreteMaterial({ map: t.split, bumpMap: t.split, bumpScale: 3, roughness: 0.96, roughnessMap: t.rough });
    const base = concreteMaterial({ map: t.paver, bumpMap: t.paver, bumpScale: 0.6, roughness: 0.92, roughnessMap: t.rough });
    const set = colour ?? "#8d9196";
    tint(main, set, 0.5);
    tint(base, set, 0.64);
    return { main, base, norm: 0.5 };
  }
  const main = concreteMaterial({ map: t.paver, bumpMap: t.paver, bumpScale: 0.6, roughness: 0.92, roughnessMap: t.rough });
  tint(main, colour ?? "#a3a3a3", 0.64);
  return { main, norm: 0.64 };
}
export function recolour(m: ProductMaterials, type: ModelType, hex: string) {
  if (!m.norm) return;
  tint(m.main, hex, m.norm);
  if (m.base && type === "quad") tint(m.base, hex, 0.64);
}

// ---------- Shapes ----------
export const L = 3.9, H = 1.9;
export const SIZES = { 9: 1.9, 6: 1.27 } as const;
export const PAVER_H = 0.6;
export const IB = { L: 3.6, W: 1.3, H: 1.2, sd: 0.14 };
export const QS = { S: 4.2, h: 0.6, gap: 0.1, rise: 0.06 };
const HOLLOW = { concrete: { grooved: true, coreX: 0.85, coreHW: 0.6 }, stone: { grooved: false, coreX: 0.95, coreHW: 0.62 } } as const;

function hollowGeometry(W: number, type: "concrete" | "stone" | "lebanese", segments = 24, bevel = look.bevel) {
  const s = new Shape();
  const k = W / 1.9;
  const gy = 0.46 * k, gw = 0.085, gd = 0.15;
  const hx = L / 2, st = gd - gw, N = 14;
  const grooved = type === "concrete", notchEnds = type === "lebanese";
  function groove(side: number, yc: number) { // one rounded (U-shaped) vertical groove
    const up = side > 0;
    const y0 = up ? yc - gw : yc + gw;
    s.lineTo(side * hx, y0);
    s.lineTo(side * (hx - st), y0);
    for (let i = 1; i < N; i++) {
      const t = (i / N) * Math.PI;
      s.lineTo(side * (hx - st - gw * Math.sin(t)), yc + (up ? -1 : 1) * gw * Math.cos(t));
    }
    const y1 = up ? yc + gw : yc - gw;
    s.lineTo(side * (hx - st), y1);
    s.lineTo(side * hx, y1);
  }
  const nw = 0.12, nd = 0.17;
  function notch(side: number) { // single centre notch on each end (Lebanese)
    const a = side > 0 ? -nw : nw, c = -a;
    s.lineTo(side * hx, a); s.lineTo(side * (hx - nd), a);
    s.lineTo(side * (hx - nd), c); s.lineTo(side * hx, c);
  }
  s.moveTo(-hx, -W / 2);
  s.lineTo(hx, -W / 2);
  if (grooved) { groove(1, -gy); groove(1, gy); }
  if (notchEnds) notch(1);
  s.lineTo(hx, W / 2);
  s.lineTo(-hx, W / 2);
  if (grooved) { groove(-1, gy); groove(-1, -gy); }
  if (notchEnds) notch(-1);
  s.closePath();
  if (type === "lebanese") {
    for (const o of lebaneseHoles(W)) {
      const h = new Path();
      h.absellipse(o.x, o.y, o.a, o.b, 0, Math.PI * 2, false, o.t);
      s.holes.push(h);
    }
  } else {
    const { coreX, coreHW } = HOLLOW[type];
    for (const x of [-coreX, coreX]) {
      const h = new Path(), hh = 0.55 * k;
      h.moveTo(x - coreHW, -hh); h.lineTo(x + coreHW, -hh);
      h.lineTo(x + coreHW, hh); h.lineTo(x - coreHW, hh); h.closePath();
      s.holes.push(h);
    }
  }
  // Real blocks are never knife-sharp: a small rounded edge (inset first, so the profile at
  // mid-height and the overall size are unchanged). Off on the low tier, and for the low-detail
  // copies drawn by the hundred in walls (too small on screen to show it).
  const bt = 0.035, bs = 0.035;
  const geo = bevel
    ? new ExtrudeGeometry(s, { depth: H - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -bs, bevelSegments: 2, curveSegments: segments })
    : new ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: segments });
  geo.rotateX(-Math.PI / 2); // cores run vertically (Y)
  geo.center();
  return geo;
}
// Leaf-shaped cores. 9 inch: 4 + (small, 3, small) + 4. 6 inch: 4 + (small, 3, small).
function lebaneseHoles(W: number) {
  const six = W < 1.5, b = six ? 0.17 : 0.2, yc = six ? 0.29 : 0.56;
  const h: { x: number; y: number; a: number; b: number; t: number }[] = [];
  const big = (x: number, y: number) => h.push({ x, y, a: 0.38, b, t: 0.2 });
  const mid = (y: number) => {
    h.push({ x: -1.52, y, a: 0.11, b: 0.11, t: 0 });
    for (const x of [-0.93, 0, 0.93]) h.push({ x, y, a: 0.36, b, t: 0.2 });
    h.push({ x: 1.53, y, a: 0.14, b: 0.1, t: 0.3 });
  };
  for (const x of [-1.4, -0.5, 0.45, 1.38]) big(x, -yc);
  if (six) mid(yc);
  else { for (const x of [-1.42, -0.46, 0.55, 1.42]) big(x, yc); mid(0); }
  return h;
}
function paverGeometry(pts: Pt[], ph = PAVER_H) {
  const sh = new Shape(pts.map((q) => new Vector2(q[0], q[1])));
  const bt = 0.05, bs = 0.05; // small rounded edge
  const geo = new ExtrudeGeometry(sh, { depth: ph - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -bs, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}
function quadGeometries() {
  const { S, h, gap, rise } = QS, t = (S - gap) / 2;
  const sq = (w: number) => new Shape([[-w / 2, -w / 2], [w / 2, -w / 2], [w / 2, w / 2], [-w / 2, w / 2]].map((q) => new Vector2(q[0], q[1])));
  const base = new ExtrudeGeometry(sq(S), { depth: h - rise, bevelEnabled: false });
  base.rotateX(-Math.PI / 2); base.translate(0, -h / 2, 0);
  const geos: BufferGeometry[] = [base];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const g = new ExtrudeGeometry(sq(t), { depth: rise, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(sx * (t + gap) / 2, h / 2 - rise, sz * (t + gap) / 2);
    geos.push(g);
  }
  return geos;
}
function interlockGeometries() {
  const { L: BL, W: BW, H: BH, sd } = IB, hx = BL / 2, hw = BW / 2, gy = 0.3, gw = 0.1, gd = 0.2;
  const outline = () => {
    const sh = new Shape();
    sh.moveTo(-hx, -hw); sh.lineTo(hx, -hw);
    for (const yc of [-gy, gy]) { sh.lineTo(hx, yc - gw); sh.lineTo(hx - gd, yc - gw); sh.lineTo(hx - gd, yc + gw); sh.lineTo(hx, yc + gw); }
    sh.lineTo(hx, hw); sh.lineTo(-hx, hw);
    for (const yc of [gy, -gy]) { sh.lineTo(-hx, yc + gw); sh.lineTo(-hx + gd, yc + gw); sh.lineTo(-hx + gd, yc - gw); sh.lineTo(-hx, yc - gw); }
    sh.closePath();
    return sh;
  };
  const base = new ExtrudeGeometry(outline(), { depth: BH - sd, bevelEnabled: false });
  base.rotateX(-Math.PI / 2); base.translate(0, -BH / 2, 0);
  const topShape = outline(), slot = new Path();
  slot.moveTo(-1.35, -0.16); slot.lineTo(1.35, -0.16); slot.lineTo(1.35, 0.16); slot.lineTo(-1.35, 0.16); slot.closePath();
  topShape.holes.push(slot);
  const top = new ExtrudeGeometry(topShape, { depth: sd, bevelEnabled: false });
  top.rotateX(-Math.PI / 2); top.translate(0, BH / 2 - sd, 0);
  return [base, top];
}

// ---------- Physics collision boxes (rigid, kept inside the outline) ----------
function polyIntervals(pts: Pt[], yy: number) {
  const xs: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) xs.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
  }
  xs.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}
export interface BoxShape { h: [number, number, number]; o: [number, number, number] }
function paverBoxes(pts: Pt[], ph = PAVER_H): BoxShape[] {
  const ys = pts.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const n = Math.max(6, Math.round((y1 - y0) / 0.1)), dy = (y1 - y0) / n;
  const rows: { lo: number; hi: number; ya: number; yb: number }[] = [];
  for (let i = 0; i < n; i++) {
    const ya = y0 + i * dy, yb = ya + dy;
    for (const ia of polyIntervals(pts, ya + 1e-4)) for (const ib of polyIntervals(pts, yb - 1e-4)) {
      const lo = Math.max(ia[0], ib[0]) + 0.01, hi = Math.min(ia[1], ib[1]) - 0.01;
      if (hi - lo < 0.02) continue;
      const prev = rows.find((q) => Math.abs(q.lo - lo) < 1e-3 && Math.abs(q.hi - hi) < 1e-3 && Math.abs(q.yb - ya) < 1e-6);
      if (prev) prev.yb = yb; else rows.push({ lo, hi, ya, yb });
    }
  }
  return rows.map((q) => ({ h: [(q.hi - q.lo) / 2, ph / 2, (q.yb - q.ya) / 2], o: [(q.lo + q.hi) / 2, 0, -(q.ya + q.yb) / 2] }));
}

// ---------- Poses ----------
// [x, y, z, rotX, rotZ, rotY]
export type Pose = [number, number, number, number, number, number?];
const SCULPTURE: Pose[] = [ // balanced hollow-block stack, bottom → top
  [0.0, 0.95, 0, 0, 0.0],
  [2.1, 3.15, 0, 0, -0.38],
  [0.5, 5.55, 0, 0, 0.52],
  [-0.8, 8.05, 0, Math.PI / 2, 0.55],
  [0.9, 10.85, 0, Math.PI / 2, -0.55],
];
function pilePoses(halfH: number, gap: number): Pose[] {
  const p: Pose[] = [[0, halfH, 0, 0, 0, 0]];
  for (let i = 1; i < 5; i++) {
    const o = i % 2 ? 1 : -1;
    p.push([0.5 * o, halfH + 0.3 + i * gap, 0.2 * ((i % 3) - 1), 0.12 * o, -0.22 * o, i * 0.8]);
  }
  return p;
}

export interface Physics { mass: number; gravity: number; scatter: number; spin: number; rest: number; fric: number; lin: number; ang: number }
export interface Model {
  geos: BufferGeometry[];
  shapes: BoxShape[];
  poses: Pose[];
  halfHeight: number;
  radius: number; // footprint radius for framing
  physics?: Physics;
}
const cache = new Map<string, Model>();
/** `lowDetail` trims curve segments for scenes that draw hundreds of copies. */
export function modelFor(type: ModelType, size: 9 | 6 = 9, lowDetail = false): Model {
  const key = type + (["concrete", "stone", "lebanese"].includes(type) ? size : "") + (lowDetail ? "-lo" : "") + (look.bevel && !lowDetail ? "-b" : "");
  let m = cache.get(key);
  if (m) return m;
  if (type === "concrete" || type === "stone" || type === "lebanese") {
    const W = SIZES[size];
    m = { geos: [hollowGeometry(W, type, lowDetail ? 8 : 24, look.bevel && !lowDetail)], shapes: [{ h: [L / 2, H / 2, W / 2], o: [0, 0, 0] }], poses: SCULPTURE, halfHeight: H / 2, radius: Math.hypot(L, W) / 2 };
  } else if (type === "iblock") {
    m = { geos: interlockGeometries(), shapes: [{ h: [IB.L / 2, IB.H / 2, IB.W / 2], o: [0, 0, 0] }], poses: pilePoses(IB.H / 2, 2.5), halfHeight: IB.H / 2, radius: Math.hypot(IB.L, IB.W) / 2 };
  } else if (type === "quad") {
    m = {
      geos: quadGeometries(), shapes: [{ h: [QS.S / 2, QS.h / 2, QS.S / 2], o: [0, 0, 0] }], poses: pilePoses(QS.h / 2, 1.9), halfHeight: QS.h / 2, radius: QS.S * 0.71,
      physics: { mass: 80, gravity: -50, scatter: 0.2, spin: 0.25, rest: 0, fric: 1.0, lin: 0.02, ang: 0.7 },
    };
  } else {
    const pts = PAVERS[type];
    const r = Math.max(...pts.map(([x, y]) => Math.hypot(x, y)));
    m = { geos: [paverGeometry(pts)], shapes: paverBoxes(pts), poses: pilePoses(PAVER_H / 2, 1.7), halfHeight: PAVER_H / 2, radius: r };
  }
  cache.set(key, m);
  return m;
}

/** One renderable product: a Group whose children share the given materials. */
export function buildMesh(model: Model, mats: ProductMaterials) {
  if (model.geos.length === 1) {
    const mesh = new Mesh(model.geos[0], mats.main);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const g = new Group();
  model.geos.forEach((geo, i) => {
    const mesh = new Mesh(geo, mats.base && i === 0 ? mats.base : mats.main);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}
