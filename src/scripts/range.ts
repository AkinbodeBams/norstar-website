// Range studio controller. Links work without JavaScript (prerendered product
// pages); this enhances them in place and drives the 3D studio.
import { categories, colourName, labelOf, products, widthMm, type Product, type ProductId } from "../data/products";
import type { Mode, RangeStudio } from "./catalogue/range-studio";

for (const section of document.querySelectorAll<HTMLElement>("[data-range]")) {
  const $ = <T extends Element = HTMLElement>(s: string) => section.querySelector<T>(s)!;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...section.querySelectorAll<T>(s)];
  const host = $("[data-range-canvas]");
  const tools = $("[data-stage-tools]");
  const hint = $("[data-stage-hint]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const colourOf = new Map<ProductId, string>();
  let selected = section.dataset.product as ProductId;
  let studio: RangeStudio | undefined, loading = false, failed = false, mode: Mode = "single";

  const find = (id: string) => products.find((p) => p.id === id)!;
  const path = (id: string) => `/products/${id}/#product-range`;
  const colour = (p: Product) => colourOf.get(p.id) ?? ("colour" in p ? p.colour : undefined);

  function render(p: Product) {
    section.dataset.product = p.id;
    $("[data-product-category]").textContent = categories.find((c) => c.id === p.category)!.label;
    $("[data-product-title]").textContent = p.name;
    $("[data-product-description]").textContent = p.form;
    const img = $<HTMLImageElement>("[data-product-image]");
    img.src = `/catalogue/${p.id}.webp`;
    img.alt = labelOf(p);
    $$<HTMLAnchorElement>("[data-cat]").forEach((a) => {
      const on = a.dataset.cat === p.category;
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    $$("[data-type-list]").forEach((l) => (l.hidden = l.dataset.typeList !== p.category));
    $$<HTMLAnchorElement>("[data-type]").forEach((a) => {
      if (a.dataset.type === p.type) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    const sibs = products.filter((q) => q.type === p.type);
    $("[data-sizes]").hidden = sibs.length < 2;
    $$<HTMLAnchorElement>("[data-size]").forEach((a) => {
      const sib = sibs.find((q) => "size" in q && q.size === a.dataset.size);
      if (!sib) return;
      a.dataset.productLink = sib.id;
      a.href = path(sib.id);
      if (sib.id === p.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    const c = colour(p);
    $("[data-colours]").hidden = !c;
    if (c) syncColour(c);
    const w = widthMm(p);
    $("[data-spec]").hidden = !w;
    if (w && "size" in p) $("[data-spec-width]").textContent = `${p.size.replace(" inch", "-inch")} (${w} mm)`;
    $("[data-product-status]").textContent = `${labelOf(p)} selected.`;
  }
  function syncColour(hex: string) {
    $("[data-colour-name]").textContent = colourName(hex);
    $<HTMLInputElement>("[data-colour-custom]").value = hex;
    $$("[data-colour]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.colour === hex.toLowerCase())));
  }

  function choose(id: ProductId) {
    if (id === selected) return;
    selected = id;
    const p = find(id);
    render(p);
    history.replaceState(null, "", path(id));
    if (studio) {
      if (mode === "stack") setMode("single");
      studio.select(id);
      const c = colour(p);
      if (c) studio.setColour(c);
    }
  }
  function setMode(m: Mode) {
    mode = m;
    $$("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    $("[data-knock]").hidden = m !== "stack";
    $("[data-rebuild]").hidden = true;
    studio?.setMode(m);
  }

  // Links: categories, type tiles, sizes.
  section.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("[data-cat],[data-product-link]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    // The no-JS hrefs end in #product-range; keep the smooth-scroll library's anchor
    // handler (on window) from scrolling the page back to the section top.
    e.stopPropagation();
    if (a.dataset.cat) {
      const first = products.find((p) => p.category === a.dataset.cat)!;
      choose(first.id);
    } else choose(a.dataset.productLink as ProductId);
    // Bring the chosen product's view on screen if the tile sat above or below it.
    const stage = $("[data-stage]").getBoundingClientRect();
    const top = 96, bottom = innerHeight - 24;
    if (stage.top < top || stage.bottom > bottom) {
      const fit = stage.height <= bottom - top;
      scrollBy({ top: fit ? (stage.top - top) - ((bottom - top) - stage.height) / 2 : stage.top - top, behavior: reduced.matches ? "auto" : "smooth" });
    }
  });
  $$("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode as Mode)));
  $("[data-knock]").addEventListener("click", () => void studio?.knock());
  $("[data-rebuild]").addEventListener("click", () => { $("[data-rebuild]").hidden = true; $("[data-knock]").hidden = false; studio?.rebuild(); });
  $$("[data-rotate]").forEach((b) => b.addEventListener("click", () => studio?.rotate((Number(b.dataset.rotate) * Math.PI) / 6)));
  const applyColour = (hex: string) => {
    colourOf.set(selected, hex);
    syncColour(hex);
    studio?.setColour(hex);
  };
  $$("[data-colour]").forEach((b) => b.addEventListener("click", () => applyColour(b.dataset.colour!)));
  $<HTMLInputElement>("[data-colour-custom]").addEventListener("input", (e) => applyColour((e.target as HTMLInputElement).value));

  // Enquiry: tick the family and seed the details without erasing typed text.
  // The button links to ?form=enquiry#enquiry, so store the seed in sessionStorage
  // for the enquiry script to apply after navigation, and also apply it to the
  // current page's form in case navigation is prevented.
  const seedEnquiry = () => {
    const p = find(selected);
    const details = document.querySelector<HTMLTextAreaElement>("[name=details]");
    const c = colour(p);
    const line = `I'm interested in the ${labelOf(p).toLowerCase()}${c ? ` (colour: ${colourName(c).toLowerCase()})` : ""}.`;
    if (details && !details.value.includes(line)) details.value = details.value ? `${details.value}\n${line}` : line;
    // Persist the seed so enquiry.ts can re-apply it after navigation to ?form=enquiry#enquiry.
    sessionStorage.setItem('norstar-enquiry-seed', JSON.stringify({ family: p.family, line }));
  };
  $("[data-range-enquiry]").addEventListener("click", seedEnquiry);

  // 3D studio: loads near the viewport; reduced motion and failures keep the still.
  async function start() {
    if (studio || loading || failed || reduced.matches) return;
    loading = true;
    try {
      const { createRangeStudio } = await import("./catalogue/range-studio");
      studio = await createRangeStudio(host, selected, {
        onState: ({ mode: m, fallen }) => {
          if (m !== "stack") return;
          $("[data-knock]").hidden = fallen;
          $("[data-rebuild]").hidden = !fallen;
        },
      });
      for (const [id, hex] of colourOf) if (id === selected) studio.setColour(hex);
      tools.hidden = false;
      hint.hidden = false;
      setTimeout(() => hint.classList.add("is-gone"), 4500);
    } catch (error) {
      failed = true;
      host.dataset.state = "failed";
      console.warn("Range studio: showing still images.", error);
    } finally {
      loading = false;
    }
  }
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { void start(); io.disconnect(); } }, { rootMargin: "500px" });

  const stickyEnquire = $("[data-range-enquiry]");
  let sectionVisible = false;
  const syncSticky = () => { stickyEnquire.hidden = !sectionVisible; };
  new IntersectionObserver(([e]) => { sectionVisible = e.isIntersecting; syncSticky(); }, { rootMargin: "-35% 0px -35% 0px" }).observe($(".studio"));

  // Warm the studio up early, in idle time after the hero film has played, so its one-off
  // setup (lighting environment, shaders) never lands mid-scroll.
  const warm = () => ("requestIdleCallback" in window ? requestIdleCallback(() => void start(), { timeout: 3000 }) : setTimeout(() => void start(), 500));
  if (document.readyState === "complete") setTimeout(warm, 6000); else addEventListener("load", () => setTimeout(warm, 6000), { once: true });
  io.observe(section);
  reduced.addEventListener("change", () => {
    if (reduced.matches) { studio?.dispose(); studio = undefined; host.dataset.state = "static"; tools.hidden = true; }
    else void start();
  });
}