// Site-wide behaviour: smooth scrolling, header state and the mobile menu.
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { afterWelcome } from "./welcome";
gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Smooth wheel scrolling (touch keeps native momentum). No `anchors` option: Lenis would
// intercept links like /#product-range on other pages and just append the hash to the current URL.
// Same-page anchor links are handled below instead.
let lenis: Lenis | undefined;
if (!reduced && !document.documentElement.hasAttribute("data-capture")) {
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.documentElement.classList.add("has-lenis");
}

// Hold scrolling until the welcome overlay is gone.
if (document.documentElement.classList.contains("is-welcome")) {
  lenis?.stop(); // Lenis drives window.scrollTo, so overflow: hidden alone does not stop it
  afterWelcome(() => {
    lenis?.start();
    ScrollTrigger.refresh(); // the pinned tracks have their full height by now
  });
}

// Arriving from another page at /#section: the browser jumps while the HTML is parsed, before
// the scripts give the pinned tracks their full height, so it lands short. Once the page has
// loaded (and the welcome has cleared), land again on the target, exactly as an in-page link
// would (unless the visitor has already scrolled, or this is a reload / back-forward, which
// restore their own position).
const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
const hashTarget = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
if (hashTarget && (!nav || nav.type === "navigate")) {
  let moved = false;
  const stop = () => (moved = true);
  // Only input after the welcome counts as the visitor taking over.
  afterWelcome(() => {
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, stop, { once: true, passive: true });
  });
  const land = () => {
    if (moved) return;
    ScrollTrigger.refresh();
    if (lenis) lenis.scrollTo(hashTarget, { offset: -72, immediate: true, force: true });
    else hashTarget.scrollIntoView({ behavior: "instant", block: "start" });
  };
  if (document.readyState === "complete") afterWelcome(() => requestAnimationFrame(land));
  else addEventListener("load", () => afterWelcome(() => requestAnimationFrame(land)), { once: true });
}

// Links to the enquiry form and the range jump straight there. The pinned scroll tracks above
// them (and the Find us map's zoom above the form) only get their full height after a refresh,
// and gliding through them would play every beat on the way and land short. The target is
// measured after a refresh instead. Other handlers on the link still run.
addEventListener("click", (e) => {
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  // Links that carry a query (e.g. ?form=enquiry#enquiry) must navigate so the
  // enquiry script can read the parameter; plain #enquiry/#product-range links
  // scroll to the section instead.
  if (url.pathname !== location.pathname || (url.hash !== "#enquiry" && url.hash !== "#product-range") || url.search) return;
  const target = document.getElementById(url.hash.slice(1));
  if (!target) return;
  e.preventDefault();
  const jump = () => {
    ScrollTrigger.refresh();
    // The range has its own top padding, so its top edge sits just under the header.
    const y = Math.round(target.getBoundingClientRect().top + scrollY - (url.hash === "#enquiry" ? 72 : 40));
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else scrollTo({ top: y, behavior: "instant" });
  };
  jump();
  requestAnimationFrame(jump); // pins settle after the first refresh; land once more
  history.pushState(null, "", url.hash);
}, { capture: true });

// Glide to other in-page anchors. Links to a different page are left to the browser.
addEventListener("click", (e) => {
  if (!lenis) return;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname !== location.pathname || url.hash.length < 2 || url.search) return;
  const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
  if (!target) return;
  e.preventDefault();
  lenis.scrollTo(target, { offset: -72 });
  history.pushState(null, "", url.hash);
});

const header = document.querySelector<HTMLElement>("[data-site-header]");
if (header) {
  let lastY = scrollY;
  let travel = 0;
  const update = () => {
    const y = scrollY;
    const beyondHero = y > Math.min(120, innerHeight * 0.15);
    header.classList.toggle("is-solid", beyondHero);
    if (!beyondHero || header.classList.contains("menu-open")) {
      header.classList.remove("is-hidden");
      travel = 0;
    } else {
      const delta = y - lastY;
      if (Math.sign(delta) !== Math.sign(travel)) travel = 0;
      travel += delta;
      if (travel > 20) {
        header.classList.add("is-hidden");
        travel = 0;
      } else if (travel < -20) {
        header.classList.remove("is-hidden");
        travel = 0;
      }
    }
    lastY = y;
  };
  addEventListener("scroll", update, { passive: true });
  update();

  // Mobile menu: the no-JS link jumps to the nav; with JS it opens a panel.
  const toggle = header.querySelector<HTMLAnchorElement>("[data-menu-toggle]")!;
  const close = () => { header.classList.remove("menu-open"); toggle.setAttribute("aria-expanded", "false"); };
  toggle.setAttribute("role", "button");
  toggle.addEventListener("click", (e) => {
    e.preventDefault();
    const open = !header.classList.contains("menu-open");
    header.classList.toggle("menu-open", open);
    if (open) header.classList.remove("is-hidden");
    toggle.setAttribute("aria-expanded", String(open));
  });
  header.querySelectorAll("[data-menu] a").forEach((a) => a.addEventListener("click", close));
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
}

// Section reveals: headings wipe up out of a mask, the copy and panels around them follow in
// a short stagger as each block enters the screen. Elements already on screen show at once
// (once the welcome overlay has cleared, so the reveal is seen rather than played behind it).
if (!reduced) {
  const groups = [".range-head", ".studio", ".quality-heading", ".quality-contact", ".purpose-layout", ".enquiry-intro", ".findus-intro", ".footer-grid"];
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -12% 0px" });
  const items: HTMLElement[] = [];
  for (const group of document.querySelectorAll<HTMLElement>(groups.join(","))) {
    [...group.children].forEach((el, i) => {
      const item = el as HTMLElement;
      item.classList.add("reveal"); // hidden straight away, so nothing flashes
      item.style.setProperty("--i", String(Math.min(i, 6)));
      items.push(item);
    });
  }
  document.documentElement.classList.add("has-reveal");
  afterWelcome(() => items.forEach((item) => io.observe(item)));
}

// The particle field and the atmosphere load once the page is idle, so they never delay the hero.
const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300));
idle(() => void import("./ambient").then((m) => m.startAmbient()).catch((error) => console.warn("Ambient field unavailable.", error)));
idle(() => void import("./stage/atmosphere").then((m) => m.startAtmosphere()).catch((error) => console.warn("Atmosphere: CSS gradient only.", error)));