// Site-wide behaviour: smooth scrolling, header state and the mobile menu.
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Smooth wheel scrolling (touch keeps native momentum). Anchor links glide too.
if (!reduced && !document.documentElement.hasAttribute("data-capture")) {
  const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95, anchors: { offset: -72 } });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.documentElement.classList.add("has-lenis");
}

const header = document.querySelector<HTMLElement>("[data-site-header]");
if (header) {
  const update = () => header.classList.toggle("is-solid", scrollY > Math.min(120, innerHeight * 0.15));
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
    toggle.setAttribute("aria-expanded", String(open));
  });
  header.querySelectorAll("[data-menu] a").forEach((a) => a.addEventListener("click", close));
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
}
