// Drives "Find us": the pinned scroll zoom (ScrollTrigger progress → map.setProgress), the HTML
// labels on the map and the location card at the end. Labels: road names sit on the longest
// straight stretch of their road, turned to it and never upside down; place names (cities,
// suburbs, estates) appear at their scale. Each frame the candidates are ranked, placed while
// they do not collide and capped per screen; hysteresis keeps them from flickering (a label
// appears only after a few clear frames and goes only after a few blocked ones).
// Reduced motion, the static tier and no-JS: the street-level SVG in FindUs.astro instead.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { location } from "../content/contact";
import { PLACES } from "./map/project";
import { getQuality } from "./stage/quality";

gsap.registerPlugin(ScrollTrigger);

for (const section of document.querySelectorAll<HTMLElement>("[data-map]")) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) continue; // street SVG instead
  const host = section.querySelector<HTMLElement>("[data-map-canvas]")!;
  const track = section.querySelector<HTMLElement>(".findus-track")!;
  const layer = section.querySelector<HTMLElement>("[data-map-labels]")!;
  const card = section.querySelector<HTMLElement>("[data-map-card]")!;
  const pinEl = section.querySelector<HTMLElement>('[data-anchor="pin"]')!;
  const intro = section.querySelector<HTMLElement>(".findus-intro")!;
  section.dataset.enhanced = "true"; // the track gets its height now, before ScrollTrigger measures
  void getQuality().then((q) => { if (q.tier === "static") { section.dataset.enhanced = "false"; ScrollTrigger.refresh(); } }); // street SVG, no track
  let raw = 0, loading = false;
  let map: import("./map/map-scene").MapScene | undefined;
  const narrow = () => innerWidth < 760;

  const st = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (s) => { raw = s.progress; map?.setProgress(raw); }, onRefresh: (s) => { raw = s.progress; map?.setProgress(raw); } });
  raw = st.progress;

  // ---------- Labels ----------
  type Slot = { el: HTMLElement; w: number; on: boolean; clear: number; blocked: number; cool: number; box?: [number, number, number, number] };
  const pool = new Map<string, Slot>();
  const slot = (key: string, text: string, cls: string) => {
    let s = pool.get(key);
    if (!s) {
      const el = document.createElement("span");
      el.className = `findus-tag ${cls}`;
      el.textContent = text;
      layer.append(el);
      s = { el, w: el.offsetWidth || text.length * 7, on: false, clear: 0, blocked: 0, cool: 0 };
      pool.set(key, s);
    }
    return s;
  };
  // Widths measured before the web fonts arrived are too narrow: measure again once they have.
  void document.fonts?.ready.then(() => { for (const sl of pool.values()) sl.w = sl.el.offsetWidth || sl.w; });
  type Box = [number, number, number, number];
  const overlaps = (a: Box, b: Box, m: number) => !(a[2] + m < b[0] || a[0] - m > b[2] || a[3] + m < b[1] || a[1] - m > b[3]);
  function placeLabels() {
    if (!map) return;
    const { roads, places } = map.labelCandidates();
    const W = host.clientWidth, H = host.clientHeight, cap = narrow() ? 7 : 14;
    type C = { key: string; text: string; cls: string; x: number; y: number; angle: number; prio: number; fitLen?: number };
    const cands: C[] = [
      ...places.map((p) => ({ key: `p:${p.name}`, text: p.name, cls: `is-${p.kind}`, x: p.x, y: p.y, angle: 0, prio: p.kind === "city" ? 1000 + p.weight : p.kind === "place" ? 500 + p.weight : 100 + p.weight })),
      ...roads.map((r) => ({ key: `r:${r.name}`, text: r.name, cls: `is-road c${r.cls}`, x: r.x, y: r.y, angle: r.angle, prio: 800 - r.cls * 100 + Math.min(99, r.length / 10), fitLen: r.length })),
    ];
    // Labels already showing are placed first and keep their place; new ones fit around them.
    const isOn = (c: C) => (pool.get(c.key)?.on ? 1 : 0);
    cands.sort((a, b) => isOn(b) - isOn(a) || b.prio - a.prio);
    // Keep clear of the copy on the left and of the card once it shows.
    const hb = host.getBoundingClientRect(), keepOut: Box[] = [];
    for (const el of [intro, card.dataset.on === "true" ? card : null]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width) keepOut.push([r.left - hb.left - 16, r.top - hb.top - 16, r.right - hb.left + 16, r.bottom - hb.top + 16]);
    }
    // Labels on their way out keep their space until they have gone.
    const candKeys = new Set(cands.map((c) => c.key));
    const placed: Box[] = [...pool].filter(([k, sl]) => sl.on && sl.box && !candKeys.has(k)).map(([, sl]) => sl.box!), want = new Set<string>();
    const pinAt = map.anchors().pin;
    for (const c of cands) {
      if (placed.length >= cap) break;
      const s = slot(c.key, c.text, c.cls);
      const keep = () => { if (s.on && s.box) placed.push(s.box); }; // blocked but still showing: hold its space
      const w = s.w + 6, h = 20;
      // Labels already showing get slightly looser rules than new ones (no flicker at the edge of fitting).
      const loose = s.on ? 1 : 0;
      if (c.fitLen !== undefined && c.fitLen < (loose ? w * 0.85 : w + 16)) { keep(); continue; } // the name must fit along its stretch
      const rad = (c.angle * Math.PI) / 180, cw = Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * h, ch = Math.abs(Math.sin(rad)) * w + Math.abs(Math.cos(rad)) * h;
      const box: Box = [c.x - cw / 2, c.y - ch / 2, c.x + cw / 2, c.y + ch / 2];
      const edge = loose ? -6 : 12;
      if (box[0] < edge || box[2] > W - edge || box[1] < 70 - (loose ? 16 : 0) || box[3] > H - edge) { keep(); continue; }
      if (pinAt.visible && overlaps(box, [pinAt.x - 30, pinAt.y - 30, pinAt.x + 230, pinAt.y + 30], 0)) { keep(); continue; } // keep clear of the pin and its chip
      if (keepOut.some((b) => overlaps(box, b, 0))) { keep(); continue; }
      if (placed.some((b) => overlaps(box, b, s.on ? 2 : 10))) { keep(); continue; } // a new label needs a clear margin
      placed.push(box);
      s.box = box;
      want.add(c.key);
      s.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) rotate(${c.angle.toFixed(1)}deg)`;
    }
    // Appear after 3 clear frames, go after 8 blocked ones, and once gone stay gone for 1.5 s;
    // never more than the cap on screen (labels on their way out make room first).
    let shown = 0;
    const off = (s: Slot) => { s.on = false; s.cool = 90; };
    for (const [key, s] of pool) {
      if (s.cool > 0) s.cool--;
      if (want.has(key)) { s.clear++; s.blocked = 0; if (!s.on && s.clear >= 3 && s.cool === 0) { s.on = true; s.w = s.el.offsetWidth || s.w; } }
      else { s.blocked++; s.clear = 0; if (s.on && s.blocked >= 8) off(s); }
      if (s.on) shown++;
    }
    for (const [key, s] of pool) if (shown > cap && s.on && !want.has(key)) { off(s); shown--; }
    // A label on its way out stays where it was while the map moves on: it goes at once if a
    // label placed this frame now overlaps it.
    const live = [...want].map((k) => pool.get(k)!.box!).filter(Boolean);
    for (const [key, s] of pool) if (s.on && !want.has(key) && s.box && live.some((b) => overlaps(s.box!, b, 0))) off(s);
    for (const s of pool.values()) s.el.dataset.on = String(s.on);
  }

  async function start() {
    if (loading) return;
    loading = true;
    try {
      const q = await getQuality();
      if (q.tier === "static") return;
      const { createMapScene } = await import("./map/map-scene");
      map = await createMapScene(host, location, PLACES);
      map.setProgress(raw);
      map.onFrame(() => {
        const pin = map!.anchors().pin;
        pinEl.style.transform = `translate3d(${pin.x.toFixed(1)}px, ${pin.y.toFixed(1)}px, 0)`;
        pinEl.dataset.visible = String(pin.visible && raw > 0.7);
        card.dataset.on = String(raw > 0.92);
        placeLabels();
      });
    } catch (error) {
      host.dataset.state = "failed";
      console.warn("Find us: showing the flat map.", error);
    }
  }

  // Loads in idle time once the reader nears the section.
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); idle(() => void start()); } }, { rootMargin: "120% 0px" });
  io.observe(section);
}
