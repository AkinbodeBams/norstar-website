// Drives "Find us": loads the 3D map near the section, keeps the HTML labels and pin button
// on their map positions, and zooms in on the pin when it is clicked.
import { location } from "../content/contact";
import { PLACES } from "./map/project";

for (const section of document.querySelectorAll<HTMLElement>("[data-map]")) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) continue; // SVG map instead
  const host = section.querySelector<HTMLElement>("[data-map-canvas]")!;
  const pin = section.querySelector<HTMLButtonElement>("[data-map-pin]")!;
  const card = section.querySelector<HTMLElement>("[data-map-card]")!;
  const back = section.querySelector<HTMLButtonElement>("[data-map-back]")!;
  const hint = section.querySelector<HTMLElement>("[data-map-hint]")!;
  const anchored = [...section.querySelectorAll<HTMLElement>("[data-anchor]")];
  let loading = false;

  async function start() {
    if (loading) return;
    loading = true;
    try {
      const { createMapScene } = await import("./map/map-scene");
      const map = await createMapScene(host, location, PLACES);
      section.dataset.enhanced = "true";
      pin.hidden = false;
      hint.hidden = false;
      map.onFrame(() => {
        const at = map.anchors();
        for (const el of anchored) {
          const a = at[el.dataset.anchor!];
          if (!a) continue;
          el.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`;
          el.dataset.visible = String(a.visible);
        }
      });
      const zoom = (inward: boolean) => {
        map.flyTo(inward ? "pin" : "overview");
        section.dataset.view = inward ? "pin" : "overview";
        pin.setAttribute("aria-expanded", String(inward));
        card.hidden = !inward;
        if (!inward) pin.focus({ preventScroll: true });
      };
      pin.addEventListener("click", () => zoom(section.dataset.view !== "pin"));
      back.addEventListener("click", () => zoom(false));
      section.addEventListener("keydown", (e) => { if (e.key === "Escape" && section.dataset.view === "pin") zoom(false); });
    } catch (error) {
      host.dataset.state = "failed";
      console.warn("Find us: showing the flat map.", error);
    }
  }

  // Loads in idle time once the reader nears the section.
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); idle(() => void start()); } }, { rootMargin: "80% 0px" });
  io.observe(section);
}
