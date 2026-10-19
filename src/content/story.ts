// Scroll beats for the Meet BlockForge story (0–1), shared by the 3D scene, the film player and the copy.
export const BEATS = { meet: 0.1, fall: [0.1, 0.24], ground: [0.18, 0.38], path: [0.3, 0.4], walls: [0.38, 0.64], slab: [0.64, 0.76], fence: [0.76, 0.88], kerb: [0.84, 0.9] } as const;
export const LINE_STARTS = [0.1, 0.22, 0.38, 0.64, 0.76, 0.9];

// ---------- Generated film (Kling 3.0, 10 s, 24 fps) ----------
// Scroll → film time, piecewise: the still moment after landing is compressed and each
// building beat gets room. [scrollStart, scrollEnd, timeStart, timeEnd] in seconds.
export const FILM_FPS = 24;
export const FILM_MAP: [number, number, number, number][] = [
  [0, 0.08, 0, 0],          // Meet copy over the first frame
  [0.08, 0.22, 0, 1.6],     // blocks fall and land
  [0.22, 0.3, 1.6, 3.8],    // they come to rest (compressed)
  [0.3, 0.5, 3.8, 5.3],     // hollow-block walls rise
  [0.5, 0.62, 5.3, 6.4],    // pavers spread across the compound
  [0.62, 0.72, 6.4, 7.2],   // the roof slab goes on
  [0.72, 0.86, 7.2, 8.4],   // boundary wall and interlock street
  [0.86, 1, 8.4, 10],       // the finished house
];
export const FILM_LINE_STARTS = [0.1, 0.26, 0.5, 0.62, 0.72, 0.88];
export const FILM_LINES = [
  { title: "It starts with a single block." },
  { title: "Hollow blocks raise the walls." },
  { title: "Pavers fill the compound." },
  { title: "The roof slab goes on." },
  { title: "Stone-dust walls and interlocks finish the street." },
  { title: "From nothing to a home.", sub: "All it takes is a block." },
];
export function filmTime(p: number) {
  const seg = FILM_MAP.find(([a, b]) => p <= b) ?? FILM_MAP[FILM_MAP.length - 1];
  const [a, b, t0, t1] = seg;
  return t0 + (b > a ? Math.min(1, Math.max(0, (p - a) / (b - a))) : 0) * (t1 - t0);
}
