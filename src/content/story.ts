// Scroll beats for the Meet BlockForge story (0–1), shared by the 3D scene, the film player and the copy.
export const BEATS = { meet: 0.1, fall: [0.1, 0.24], ground: [0.18, 0.38], path: [0.3, 0.4], walls: [0.38, 0.64], slab: [0.64, 0.76], fence: [0.76, 0.88], kerb: [0.84, 0.9] } as const;
export const LINE_STARTS = [0.1, 0.22, 0.38, 0.64, 0.76, 0.9];

// ---------- Generated film (Kling 3.0, 24 fps, 601 frames / 25 s) ----------
// Three Kling clips joined: the house build (0–10 s), a camera pull-back (10–15 s) and
// the street (15–25 s: interlock road, then two houses and a warehouse rise).
// Scroll → film time, piecewise: the house build keeps its pacing in the first 60% of the
// scroll; still moments are compressed. [scrollStart, scrollEnd, timeStart, timeEnd] in seconds.
export const FILM_FPS = 24;
export const FILM_MAP: [number, number, number, number][] = [
  [0, 0.048, 0, 0],            // Meet copy over the first frame
  [0.048, 0.132, 0, 1.6],      // blocks fall and land
  [0.132, 0.18, 1.6, 3.8],     // they come to rest (compressed)
  [0.18, 0.3, 3.8, 5.3],       // hollow-block walls rise
  [0.3, 0.372, 5.3, 6.4],      // pavers spread across the compound
  [0.372, 0.432, 6.4, 7.2],    // the roof slab goes on
  [0.432, 0.516, 7.2, 8.4],    // boundary wall and interlock street
  [0.516, 0.6, 8.4, 10],       // the finished house
  [0.6, 0.68, 10, 15],         // the camera pulls back
  [0.68, 0.72, 15, 16.3],      // first pavers arrive (compressed)
  [0.72, 0.86, 16.3, 22.4],    // the interlock road and its junction are laid
  [0.86, 0.95, 22.4, 24.2],    // two houses and a warehouse rise along it
  [0.95, 1, 24.2, 25],         // the finished street
];
export const FILM_MEET_OUT = [0.033, 0.06]; // scroll range over which the Meet copy fades out
// Horizontal crop focus for narrow screens: centred on the house until this frame, then
// easing to this fraction of the frame width by the last frame, where the street sits right.
export const FILM_FOCUS = [240, 0.64] as const;
export const FILM_LINE_STARTS = [0.06, 0.156, 0.3, 0.372, 0.432, 0.528, 0.7, 0.88];
export const FILM_LINES = [
  { title: "It starts with a single block." },
  { title: "Hollow blocks raise the walls." },
  { title: "Pavers fill the compound." },
  { title: "The roof slab goes on." },
  { title: "Stone-dust walls and interlocks finish the street." },
  { title: "From nothing to a home." },
  { title: "Interlocking pavers lay the road." },
  { title: "Then a street.", sub: "All it takes is a block." },
];
export function filmTime(p: number) {
  const seg = FILM_MAP.find(([a, b]) => p <= b) ?? FILM_MAP[FILM_MAP.length - 1];
  const [a, b, t0, t1] = seg;
  return t0 + (b > a ? Math.min(1, Math.max(0, (p - a) / (b - a))) : 0) * (t1 - t0);
}

// ---------- Three.js edition of the film (branch threejs-scroll) ----------
// The same story and copy as the film (FILM_LINES, FILM_LINE_STARTS, FILM_MEET_OUT), built
// live from catalogue models by catalogue/film-scene.ts. Scroll windows (0–1) for each beat.
export const FILM3D = {
  float: 0.06,               // the blocks hang in the air under the Meet copy
  fall: [0.05, 0.13],        // they fall and land
  vanish: [0.15, 0.175],     // and give way to the first course
  walls: [0.156, 0.3],
  ground: [0.29, 0.37],
  slab: [0.365, 0.43],
  fence: [0.43, 0.5],
  apron: [0.47, 0.53],
  road: [0.7, 0.84],
  junction: [0.78, 0.87],
  houses: [0.86, 0.95],
} as const;

// ---------- Continuous edition (branch feat/continuous-3d) ----------
// A longer pinned track (~9.5 screens) and a camera that travels: it drifts in through the
// hanging blocks, orbits and lowers to eye level as the walls rise, climbs to an aerial view
// of the house and the road, then settles on one hollow block that carries into Standards.
export const STORY = {
  meetOut: [0.035, 0.065],
  fall: [0.1, 0.17],
  vanish: [0.18, 0.2],
  walls: [0.19, 0.38],
  ground: [0.38, 0.46],
  slab: [0.46, 0.53],
  fence: [0.53, 0.6],
  apron: [0.58, 0.63],
  road: [0.66, 0.79],
  junction: [0.73, 0.81],
  houses: [0.8, 0.88],
  handoff: [0.86, 0.985],    // one hollow block lifts off the house and the camera settles on it
  dissolve: [0.925, 0.99],   // everything else dissolves into the page
} as const;
export const STORY_LINE_STARTS = [0.04, 0.19, 0.38, 0.46, 0.53, 0.63, 0.66, 0.8];
// Beats for the static fallback stills (one image each, crossfaded with scroll).
export const STORY_BEATS = [0.0, 0.1, 0.3, 0.45, 0.6, 0.79, 0.88, 1.0];
