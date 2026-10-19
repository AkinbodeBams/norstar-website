// Builds src/content/map-shapes.json for the "Find us" map from Natural Earth 1:10m
// countries (world-atlas, public domain). Keeps Nigeria and the countries around it,
// simplified (Douglas–Peucker, in degrees) and rounded so the file stays small.
// Run: node scripts/prepare-map.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/countries-10m.json"), "utf8"));
const world = feature(topo, topo.objects.countries);

const BOX = { w: -6, e: 22, s: -4, n: 20 }; // the region the map can show
const TOL = { Nigeria: 0.006, other: 0.03 }; // ≈ 0.7 km and 3 km

function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  // Rings are closed (first point = last), so split at the point farthest from the start.
  let far = 1, best = 0;
  pts.forEach(([x, y], i) => { const d = Math.hypot(x - pts[0][0], y - pts[0][1]); if (d > best) { best = d; far = i; } });
  keep[0] = keep[far] = keep[pts.length - 1] = 1;
  const stack = [[0, far], [far, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-12;
    let worst = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const inBox = ([x, y]) => x > BOX.w && x < BOX.e && y > BOX.s && y < BOX.n;
const round = (n) => Math.round(n * 1e4) / 1e4;

const countries = [];
for (const f of world.features) {
  const name = f.properties.name;
  const polys = f.geometry?.type === "Polygon" ? [f.geometry.coordinates] : f.geometry?.type === "MultiPolygon" ? f.geometry.coordinates : [];
  const tol = name === "Nigeria" ? TOL.Nigeria : TOL.other;
  const kept = [];
  for (const poly of polys) {
    if (!poly[0].some(inBox)) continue;
    const rings = poly.map((r) => simplify(r, tol).map(([x, y]) => [round(x), round(y)])).filter((r) => r.length >= 4);
    // Drop specks (tiny islands) that would only add draw calls.
    const [outer] = rings;
    if (!outer) continue;
    let area = 0;
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) area += (outer[j][0] + outer[i][0]) * (outer[j][1] - outer[i][1]);
    if (Math.abs(area / 2) < 0.004) continue;
    kept.push(rings);
  }
  if (kept.length) countries.push({ name, polygons: kept });
}
countries.sort((a, b) => (a.name === "Nigeria") - (b.name === "Nigeria"));

const out = { source: "Natural Earth 1:10m admin-0 countries via world-atlas 2.0.2 (public domain)", countries };
writeFileSync(new URL("../src/content/map-shapes.json", import.meta.url), JSON.stringify(out));
const pts = countries.reduce((n, c) => n + c.polygons.flat().reduce((m, r) => m + r.length, 0), 0);
console.log(`${countries.length} countries, ${pts} points:`, countries.map((c) => c.name).join(", "));
