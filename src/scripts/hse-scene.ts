// Health and safety icons: thirteen small three.js icons (the five QHSES pillars and eight Life-Saving
// Rules) used by the About us scene (about-scene.ts), one per scroll step. An icon is built from a few
// matt gold parts: as its step approaches the parts fly in from scattered positions and settle, the
// outlines draw in, and the icon sways gently; as the page moves on it comes apart the same way.
// No textures, no assets.
import {
  BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, EdgesGeometry, ExtrudeGeometry, Group,
  LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, Path, Shape, TorusGeometry, Vector3,
} from "three";

export const ICONS = ["quality", "health", "safety", "environment", "security", "permit", "fire", "plant", "dropped", "lifting", "energy", "height", "journey"];
const GOLD = 0xcfa44a, LINE = 0xf4cd75;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const back = (t: number) => { t = clamp(t); const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }; // slight overshoot

type Add = (geo: BufferGeometry, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => Mesh;
type Builder = (add: Add) => void;

const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
const cyl = (r: number, h: number, seg = 24) => new CylinderGeometry(r, r, h, seg);
const ring = (r: number, t: number, arc = Math.PI * 2) => new TorusGeometry(r, t, 12, 48, arc);
function ex(shape: Shape, depth = 0.3, bevel = 0.04) {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function poly(pts: number[][]) {
  const s = new Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
/** A tick made of two bars, centred on (cx, cy) and scaled by s. */
function tick(add: Add, cx = 0, cy = 0, s = 1, z = 0) {
  add(box(0.2 * s, 0.46 * s, 0.2), cx - 0.3 * s, cy - 0.15 * s, z, 0, 0, Math.PI / 4);
  add(box(0.2 * s, 0.95 * s, 0.2), cx + 0.175 * s, cy + 0.03 * s, z, 0, 0, -Math.PI / 4);
}

const BUILD: Record<string, Builder> = {
  quality(add) { add(ring(0.82, 0.1)); tick(add, 0, 0, 0.95); },
  health(add) { add(box(0.46, 1.4, 0.3)); add(box(1.4, 0.46, 0.3)); add(ring(0.98, 0.05)); },
  safety(add) {
    const s = new Shape();
    s.moveTo(0, 1.05); s.lineTo(0.82, 0.74); s.lineTo(0.82, 0.12); s.quadraticCurveTo(0.82, -0.62, 0, -1.05);
    s.quadraticCurveTo(-0.82, -0.62, -0.82, 0.12); s.lineTo(-0.82, 0.74); s.closePath();
    add(ex(s, 0.2, 0.05));
    tick(add, 0, 0.05, 0.62, 0.22);
  },
  environment(add) {
    const s = new Shape();
    s.moveTo(0, -0.8); s.bezierCurveTo(1.0, -0.3, 0.8, 0.6, 0, 1.05); s.bezierCurveTo(-0.8, 0.6, -1.0, -0.3, 0, -0.8);
    add(ex(s, 0.16, 0.04), 0, 0.1);
    add(box(0.07, 1.5, 0.12), 0, 0.12, 0.14);
    add(cyl(0.05, 0.5), 0, -0.95, 0, 0, 0, 0.35);
  },
  security(add) {
    add(box(1.25, 0.95, 0.55), 0, -0.32);
    add(ring(0.42, 0.1, Math.PI), 0, 0.15);
    add(box(0.2, 0.55, 0.2), -0.42, 0.0); add(box(0.2, 0.55, 0.2), 0.42, 0.0);
    add(cyl(0.11, 0.1, 16), 0, -0.25, 0.3, Math.PI / 2);
  },
  permit(add) {
    add(box(1.25, 1.65, 0.14));
    add(box(0.55, 0.22, 0.24), 0, 0.85);
    for (const y of [0.3, -0.05, -0.4]) add(box(0.78, 0.08, 0.2), 0, y, 0.1);
  },
  fire(add) {
    add(ring(0.72, 0.07)); add(ring(0.3, 0.07));
    for (const [x, y, r] of [[0, 0.98, 0], [0, -0.98, 0], [0.98, 0, 1], [-0.98, 0, 1]] as const) add(box(0.09, 0.5, 0.1), x, y, 0, 0, 0, r ? Math.PI / 2 : 0);
    add(cyl(0.09, 0.12, 16), 0, 0, 0, Math.PI / 2);
  },
  plant(add) {
    const s = new Shape(), n = 8, ri = 0.74, ro = 1;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      for (const [da, r] of [[-0.3, ri], [-0.17, ro], [0.17, ro], [0.3, ri]] as const) {
        const x = Math.cos(a + da) * r, y = Math.sin(a + da) * r;
        if (!i && da === -0.3) s.moveTo(x, y); else s.lineTo(x, y);
      }
    }
    s.closePath();
    const hole = new Path(); hole.absarc(0, 0, 0.34, 0, Math.PI * 2, true); s.holes.push(hole);
    add(ex(s, 0.34, 0.03));
  },
  dropped(add) {
    add(box(0.62, 0.62, 0.62), 0, 0.68, 0, 0.3, 0.5, 0.2);
    add(cyl(0.07, 0.5), 0, 0.05);
    add(new ConeGeometry(0.28, 0.45, 20), 0, -0.4, 0, Math.PI);
    add(box(1.7, 0.08, 0.9), 0, -0.9);
  },
  lifting(add) {
    add(box(1.5, 0.13, 0.22), 0, 1.0);
    add(cyl(0.035, 0.75, 8), 0, 0.57);
    add(ring(0.2, 0.07, Math.PI * 1.5), 0, 0.05, 0, 0, 0, Math.PI * 0.75);
    add(box(0.95, 0.5, 0.6), 0, -0.62);
  },
  energy(add) {
    add(ex(poly([[0.22, 1], [-0.45, 0.05], [-0.04, 0.05], [-0.22, -1], [0.5, -0.12], [0.1, -0.12]]), 0.2, 0.03));
    add(ring(0.98, 0.05));
    add(box(0.09, 2.15, 0.1), 0, 0, 0.18, 0, 0, Math.PI / 4);
  },
  height(add) {
    add(box(0.1, 2.1, 0.16), -0.4, 0); add(box(0.1, 2.1, 0.16), 0.4, 0);
    for (let i = 0; i < 5; i++) add(box(0.8, 0.08, 0.12), 0, -0.8 + i * 0.4);
  },
  journey(add) {
    add(box(1.15, 0.8, 0.7), -0.38, 0.12);
    add(box(0.62, 0.58, 0.7), 0.52, 0.01);
    for (const x of [-0.7, 0.5]) for (const z of [-0.38, 0.38]) add(cyl(0.22, 0.12, 20), x, -0.42, z, Math.PI / 2);
    add(box(2.0, 0.04, 0.3), 0, -0.72, 0);
  },
};

export interface Icon {
  group: Group; parts: { m: Mesh; p: Vector3; r: Vector3; from: Vector3; spin: Vector3 }[];
  mats: MeshStandardMaterial[]; lines: LineBasicMaterial[]; seed: number;
}

export function buildIcon(name: string, seed: number): Icon {
  const group = new Group();
  const fill = new MeshStandardMaterial({ color: GOLD, roughness: 0.92, metalness: 0, envMapIntensity: 0.35, transparent: true, opacity: 0 });
  const edge = new LineBasicMaterial({ color: LINE, transparent: true, opacity: 0 });
  const parts: Icon["parts"] = [];
  const add: Add = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new Mesh(geo, fill);
    m.add(new LineSegments(new EdgesGeometry(geo, 28), edge));
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    group.add(m);
    const k = parts.length + 1, h = (a: number) => Math.sin(seed * 12.9898 + k * a) * 43758.5453 % 1;
    parts.push({
      m, p: m.position.clone(), r: new Vector3(rx, ry, rz),
      from: new Vector3(h(78.2) * 3, h(37.7) * 3 + 1, h(11.3) * 3 - 1).setLength(2.2 + Math.abs(h(5.1))),
      spin: new Vector3(h(3.3) * 3, h(9.1) * 3, h(6.7) * 3),
    });
    return m;
  };
  BUILD[name](add);
  return { group, parts, mats: [fill], lines: [edge], seed };
}

/** Parts fly in from scattered positions in sequence (t 0 → 1), outlines draw in, then the icon sways. */
export function poseIcon(ic: Icon, t: number, time: number) {
  const n = ic.parts.length;
  ic.parts.forEach((pt, i) => {
    const local = clamp((t - (i / n) * 0.45) / 0.55), e = 1 - back(local), s = smooth(local * 1.6);
    pt.m.position.set(pt.p.x + pt.from.x * e, pt.p.y + pt.from.y * e, pt.p.z + pt.from.z * e);
    pt.m.rotation.set(pt.r.x + pt.spin.x * e, pt.r.y + pt.spin.y * e, pt.r.z + pt.spin.z * e);
    pt.m.scale.setScalar(Math.max(0.001, s));
  });
  ic.mats[0].opacity = smooth(t * 1.8);
  ic.lines[0].opacity = smooth((t - 0.15) * 1.6) * 0.6;
  ic.group.rotation.y = Math.sin(time * 0.7 + ic.seed) * 0.5 * smooth(t * 2) + (1 - smooth(t)) * 1.2;
  ic.group.rotation.x = Math.sin(time * 0.5 + ic.seed * 2) * 0.08;
  ic.group.position.y = Math.sin(time * 0.9 + ic.seed) * 0.05;
}
