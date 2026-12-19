// Range studio controller. Links work without JavaScript (prerendered product
// pages); this enhances them in place and drives the 3D studio (single view only).
import { colourName, dimsParts, firstOfCategory, isLive, labelOf, liveCategories as fallbackCategories, products as fallbackProducts, type Product, type ProductId } from "../data/products";
import type { SiteKnowledge } from "../knowledge/site";
import type { RangeStudio } from "./catalogue/range-studio";
import { drawBlock } from "../lib/blockDrawing";
import { profileSpec } from "../admin/profileSpecs";

for (const section of document.querySelectorAll<HTMLElement>("[data-range]")) {
  const $ = <T extends Element = HTMLElement>(s: string) => section.querySelector<T>(s)!;
  const $$ = <T extends Element = HTMLElement>(s: string) => [...section.querySelectorAll<T>(s)];
  const host = $("[data-range-canvas]");
  const tools = $("[data-stage-tools]");
  const hint = $("[data-stage-hint]");
  const stage = $("[data-stage]");
  const viewToggle = $("[data-view-toggle]");
  const drawingSvg = $<SVGSVGElement>("[data-drawing-svg]");
  const drawingNote = $("[data-drawing-note]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const knowledge: SiteKnowledge | undefined = section.querySelector<HTMLScriptElement>("[data-range-knowledge]")?.textContent
    ? JSON.parse(section.querySelector<HTMLScriptElement>("[data-range-knowledge]")!.textContent!) as SiteKnowledge
    : undefined;
  const products: readonly Product[] = knowledge?.products ?? fallbackProducts;
  const liveCategories = knowledge?.categories.filter((c) => c.enabled) ?? fallbackCategories;
  const liveGroups = knowledge?.groups.filter((g) => liveCategories.some((c) => c.id === g.category)) ?? [];
  const colours = knowledge?.colours ?? [];
  const colourOf = new Map<ProductId, string>();
  let selected = section.dataset.product as ProductId;
  let studio: RangeStudio | undefined, loading = false, failed = false;
  let view: "3d" | "2d" = "3d";

  const find = (id: string) => products.find((p) => p.id === id)!;
  const path = (id: string) => `/products/${id}/#product-range`;
  const colour = (p: Product) => colourOf.get(p.id) ?? ("colour" in p ? p.colour : undefined);
  // Colour sent to the 3D model: user/product colour, or the grade's preview tone (Plus grade).
  const studioColour = (p: Product) => colour(p) ?? ("tone" in p ? p.tone : undefined);

  // 2D view: the dimensioned plan and elevation, drawn from the product's dimensions.
  function renderDrawing(p: Product) {
    const m = dimsParts(p);
    if (!m) return;
    const spec = profileSpec(p.group, m.w);
    // Pick the arrangement (elevation under or beside the plan) that draws larger in the stage.
    const room = { w: Math.max(stage.clientWidth - 36, 1), h: Math.max(stage.clientHeight - 82, 1) };
    const scale = (v: string) => { const [, , vw, vh] = v.split(" ").map(Number); return Math.min(room.w / vw, room.h / vh); };
    const stacked = drawBlock(m.l, m.w, m.h, spec, labelOf(p), "stack");
    const beside = drawBlock(m.l, m.w, m.h, spec, labelOf(p), "row");
    const d = scale(beside.viewBox) > scale(stacked.viewBox) * 1.05 ? beside : stacked;
    drawingSvg.setAttribute("viewBox", d.viewBox);
    drawingSvg.setAttribute("aria-label", d.ariaLabel);
    drawingSvg.innerHTML = d.inner;
    // drawingNote.textContent = spec?.drawn
    //   ? `Plan and elevation in millimetres. Schematic, not for manufacture.${spec.layout === "three-row" ? " Opening positions are indicative." : ""}`
    //   : "Outer dimensions in millimetres.";
  }
  function setView(next: "3d" | "2d") {
    view = next;
    stage.dataset.view = next;
    $$<HTMLButtonElement>("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === next)));
    if (next === "2d") renderDrawing(find(selected));
  }
  function syncView(p: Product) {
    const has = !!dimsParts(p);
    viewToggle.hidden = !has;
    if (!has && view === "2d") setView("3d");
    else if (has && view === "2d") renderDrawing(p);
  }
  $$<HTMLButtonElement>("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view as "3d" | "2d")));
  new ResizeObserver(() => { if (view === "2d") renderDrawing(find(selected)); }).observe(stage);

  let specIndex = 0;
  function render(p: Product) {
    section.dataset.product = p.id;
    specIndex = 0;
    $("[data-product-category]").textContent = liveCategories.find((c) => c.id === p.category)!.label;
    $("[data-product-title]").textContent = p.name;
    $("[data-product-description]").textContent = p.form;
    const img = $<HTMLImageElement>("[data-product-image]");
    img.src = p.image ?? `/catalogue/${p.id}.webp`;
    img.alt = p.alt ?? labelOf(p);
    $$<HTMLAnchorElement>("[data-cat]").forEach((a) => {
      if (a.dataset.cat === p.category) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    $$<HTMLAnchorElement>("[data-group]").forEach((a) => {
      if (a.dataset.group === p.group) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    $$("[data-type-list]").forEach((l) => (l.hidden = l.dataset.typeList !== p.group));
    $$<HTMLAnchorElement>("[data-type]").forEach((a) => {
      if (a.dataset.type === p.grade) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    const sibs = products.filter((q) => q.grade === p.grade && q.group === p.group && isLive(q, liveCategories));
    $$("[data-sizes]").forEach((el) => (el.hidden = sibs.length < 2));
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
    const m = dimsParts(p);
    const spec = $("[data-spec]");
    spec.hidden = !m;
    if (m) {
      $("[data-spec-length]").textContent = `${m.l}mm (${Math.round(m.l / 25.4)} inches)`;
      $("[data-spec-width]").textContent = `${m.w}mm (${Math.round(m.w / 25.4)} inches)`;
      $("[data-spec-height]").textContent = `${m.h}mm (${Math.round(m.h / 25.4)} inches)`;
    }
    showSpecCell(specIndex);
    syncView(p);
    $("[data-product-status]").textContent = `${labelOf(p)} selected.`;
  }
  function showSpecCell(index: number) {
    const spec = $("[data-spec]");
    if (!spec || spec.hidden) return;
    $$<HTMLElement>("[data-spec-index]").forEach((cell, i) => {
      cell.classList.toggle("is-active", i === index);
    });
    $<HTMLButtonElement>(".spec-prev").disabled = index <= 0;
    $<HTMLButtonElement>(".spec-next").disabled = index >= 2;
  }
  function syncColour(hex: string) {
    $("[data-colour-name]").textContent = colourName(hex, colours);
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
      studio.select(id);
      const c = studioColour(p);
      if (c) studio.setColour(c);
    }
  }

  // Links: categories, Hollow/Porous toggle, type tiles, sizes.
  section.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("[data-cat],[data-product-link]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    // The no-JS hrefs end in #product-range; keep the smooth-scroll library's anchor
    // handler (on window) from scrolling the page back to the section top.
    e.stopPropagation();
    if (a.dataset.cat) choose(firstOfCategory(a.dataset.cat, products, liveCategories, liveGroups).id);
    else choose(a.dataset.productLink as ProductId);
    // Bring the chosen product's view on screen if the tile sat above or below it.
    const stage = $("[data-stage]").getBoundingClientRect();
    const top = 96, bottom = innerHeight - 24;
    if (stage.top < top || stage.bottom > bottom) {
      const fit = stage.height <= bottom - top;
      scrollBy({ top: fit ? (stage.top - top) - ((bottom - top) - stage.height) / 2 : stage.top - top, behavior: reduced.matches ? "auto" : "smooth" });
    }
  });
  $$("[data-rotate]").forEach((b) => b.addEventListener("click", () => studio?.rotate((Number(b.dataset.rotate) * Math.PI) / 6)));
  $<HTMLButtonElement>(".spec-prev").addEventListener("click", () => { if (specIndex > 0) { specIndex--; showSpecCell(specIndex); } });
  $<HTMLButtonElement>(".spec-next").addEventListener("click", () => { if (specIndex < 2) { specIndex++; showSpecCell(specIndex); } });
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
    sessionStorage.setItem('norstar-enquiry-seed', JSON.stringify({ family: p.family, id: p.id, line }));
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
      studio = await createRangeStudio(host, selected, { onState: () => {} }, products);
      for (const [id, hex] of colourOf) if (id === selected) studio.setColour(hex);
      const tone = studioColour(find(selected));
      if (tone) studio.setColour(tone);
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
  syncView(find(selected));
  reduced.addEventListener("change", () => {
    if (reduced.matches) { studio?.dispose(); studio = undefined; host.dataset.state = "static"; tools.hidden = true; }
    else void start();
  });
}