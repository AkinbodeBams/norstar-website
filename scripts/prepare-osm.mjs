// Builds src/content/map-osm.json for the "Find us" scroll zoom from OpenStreetMap (Overpass API,
// © OpenStreetMap contributors, ODbL). Run by hand; the output is committed, so the site makes no
// map requests at run time. Re-run to refresh the data.
//   node scripts/prepare-osm.mjs
// Also writes artifacts/verification/osm-names.json: each name from our address, matched against
// OSM (exact / differently named / not found).
import { mkdirSync, writeFileSync } from "node:fs";

const PIN = { lat: 6.4462961, lon: 3.573056 };
const NIGERIA = "4.0,2.6,14.0,15.0";
const LAGOS = "6.35,2.68,6.75,4.36";
const LEKKI = "6.40,3.45,6.52,3.70";
const D = 0.0135; // ≈ 1.5 km around the yard
const STREET = `${PIN.lat - D},${PIN.lon - D},${PIN.lat + D},${PIN.lon + D}`;

const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
async function overpass(q) {
  for (let attempt = 0; attempt < 9; attempt++) {
    const url = MIRRORS[attempt % MIRRORS.length];
    try {
      const res = await fetch(url, {
        method: "POST",
        body: "data=" + encodeURIComponent(`[out:json][timeout:180];${q}`),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "norstar-site-map-prep/1.0" },
        signal: AbortSignal.timeout(150000),
      });
      if (res.ok) return (await res.json()).elements;
      console.warn(`${new URL(url).host} ${res.status}, retrying…`);
    } catch (e) { console.warn(`${new URL(url).host} ${e.message}, retrying…`); }
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
  }
  throw new Error("Overpass unavailable");
}

// Douglas–Peucker on [lon, lat] points (tolerance in degrees).
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  // A closed ring (first point = last) would measure every point against a zero-length segment:
  // split it at the point farthest from the start first.
  let far = pts.length - 1;
  if (pts[0][0] === pts[far][0] && pts[0][1] === pts[far][1]) {
    let best = -1;
    pts.forEach(([x, y], i) => { const d = Math.hypot(x - pts[0][0], y - pts[0][1]); if (d > best) { best = d; far = i; } });
    keep[far] = 1;
  }
  const stack = far === pts.length - 1 ? [[0, far]] : [[0, far], [far, pts.length - 1]];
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
const r5 = (n) => Math.round(n * 1e5) / 1e5;
const line = (geom, tol) => simplify(geom.map((g) => [g.lon, g.lat]), tol).map(([x, y]) => [r5(x), r5(y)]);

/** Joins way segments (end to end) into closed rings. */
function rings(ways) {
  const segs = ways.map((w) => w.map((p) => [p.lon, p.lat]));
  const out = [];
  const key = (p) => `${p[0].toFixed(7)},${p[1].toFixed(7)}`;
  while (segs.length) {
    let ring = segs.pop();
    let grown = true;
    while (grown && key(ring[0]) !== key(ring[ring.length - 1])) {
      grown = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], end = key(ring[ring.length - 1]);
        if (key(s[0]) === end) ring = ring.concat(s.slice(1));
        else if (key(s[s.length - 1]) === end) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        segs.splice(i, 1); grown = true; break;
      }
    }
    if (ring.length >= 4) out.push(ring);
  }
  return out;
}

console.log("Lagos State boundary…");
const lagosWays = await overpass(`rel["boundary"="administrative"]["admin_level"="4"]["name"~"^Lagos"](${LAGOS});way(r:"outer");out geom;`);
const lagos = rings(lagosWays.map((w) => w.geometry))
  .map((r) => simplify(r, 0.002).map(([x, y]) => [r5(x), r5(y)])).filter((r) => r.length >= 4);

console.log("Cities…");
const cities = (await overpass(`node["place"="city"](${NIGERIA});out;`))
  .filter((n) => n.tags?.name)
  .map((n) => ({ name: n.tags["name:en"] ?? n.tags.name, lon: r5(n.lon), lat: r5(n.lat), pop: +(n.tags.population ?? 0) || 0 }))
  .sort((a, b) => b.pop - a.pop);

console.log("Roads…");
const MAJOR = "motorway|trunk|primary";
const roadsLagos = await overpass(`way["highway"~"^(${MAJOR})$"](${LAGOS});out geom tags;`);
const roadsLekki = await overpass(`way["highway"~"^(${MAJOR}|secondary|tertiary)$"](${LEKKI});out geom tags;`);
const roadsStreet = await overpass(`way["highway"~"^(${MAJOR}|secondary|tertiary|residential|unclassified|living_street|service)$"](${STREET});out geom tags;`);
const CLASS = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, residential: 4, unclassified: 4, living_street: 4, service: 5 };
const roads = new Map();
const addRoads = (els, tol, scope) => {
  for (const w of els) {
    const hw = w.tags.highway.replace(/_link$/, "");
    if (!(hw in CLASS)) continue;
    if (hw === "service" && !w.tags.name) continue; // unnamed service lanes add clutter
    const prev = roads.get(w.id);
    if (prev && prev.tol <= tol) continue; // keep the most detailed copy
    roads.set(w.id, { id: w.id, name: w.tags.name ?? "", cls: CLASS[hw], scope, tol, pts: line(w.geometry, tol) });
  }
};
addRoads(roadsLagos, 0.0006, "lagos");
addRoads(roadsLekki, 0.00015, "lekki");
addRoads(roadsStreet, 0.00002, "street");

console.log("Places and water…");
const places = (await overpass(`(node["place"~"^(suburb|neighbourhood|quarter|town|village)$"](${LEKKI});way["landuse"="residential"]["name"](${STREET});way["amenity"]["name"](${STREET}););out center tags;`))
  .filter((e) => e.tags?.name)
  .map((e) => ({ name: e.tags.name, kind: e.tags.place ?? (e.tags.landuse ? "estate" : e.tags.amenity), lon: r5(e.lon ?? e.center.lon), lat: r5(e.lat ?? e.center.lat) }));
const waterEls = await overpass(`(way["natural"="water"](${LEKKI});relation["natural"="water"](${LEKKI}););out geom;`);
const water = [];
for (const e of waterEls) {
  const ways = e.type === "way" ? [e.geometry] : e.members.filter((m) => m.type === "way" && m.role !== "inner" && m.geometry).map((m) => m.geometry);
  for (const r of rings(ways)) {
    const s = simplify(r, 0.0001).map(([x, y]) => [r5(x), r5(y)]);
    if (s.length < 4) continue;
    let area = 0;
    for (let i = 0, j = s.length - 1; i < s.length; j = i++) area += (s[j][0] + s[i][0]) * (s[j][1] - s[i][1]);
    if (Math.abs(area / 2) > 2e-6) water.push(s);
  }
}
const coast = (await overpass(`way["natural"="coastline"](${LEKKI});out geom;`)).map((w) => line(w.geometry, 0.0001));

// ---------- Names from our address, against OSM ----------
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const allNames = [...new Set([...roads.values()].map((r) => r.name).concat(places.map((p) => p.name)).filter(Boolean))];
const nearest = (pts) => Math.min(...pts.map(([x, y]) => Math.hypot((x - PIN.lon) * 110.6, (y - PIN.lat) * 110.6)));
const report = ["Afolabi Bolaji Drive", "Lekki Scheme II", "Ajah", "Lekki-Epe Expressway", "Lekki"].map((want) => {
  const exact = allNames.find((n) => norm(n) === norm(want));
  if (exact) {
    const road = [...roads.values()].find((r) => r.name === exact);
    return { requested: want, status: "exact", osm: exact, kmFromPin: road ? +nearest(road.pts).toFixed(2) : undefined };
  }
  const words = norm(want).split(" ").filter((w) => w.length > 2);
  const close = allNames.filter((n) => words.every((w) => norm(n).includes(w)) || words.some((w) => norm(n).includes(w) && w.length > 4));
  return close.length ? { requested: want, status: "differently named", osm: close.slice(0, 5) } : { requested: want, status: "not found" };
});

const out = {
  source: "OpenStreetMap via the Overpass API",
  licence: "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)",
  date: new Date().toISOString().slice(0, 10),
  pin: PIN,
  lagos, cities,
  roads: [...roads.values()].map(({ name, cls, scope, pts }) => ({ name, cls, scope, pts })),
  places, water, coast,
};
writeFileSync(new URL("../src/content/map-osm.json", import.meta.url), JSON.stringify(out));
mkdirSync(new URL("../artifacts/verification/", import.meta.url), { recursive: true });
writeFileSync(new URL("../artifacts/verification/osm-names.json", import.meta.url), JSON.stringify({ date: out.date, report }, null, 2));
const pts = out.roads.reduce((n, r) => n + r.pts.length, 0);
console.log(`Lagos rings ${lagos.length}, cities ${cities.length}, roads ${out.roads.length} (${pts} points), places ${places.length}, water ${water.length}, coast ${coast.length}`);
console.log(JSON.stringify(report, null, 1));
