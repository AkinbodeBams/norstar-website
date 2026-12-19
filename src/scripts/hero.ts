// Hero: the poster (the film's first frame) shows at once and the headline rises, then
// the film fades in over it. The file runs forward then in reverse (baked in, so it ends
// on its first frame) and loops while the hero is on screen.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { afterWelcome } from "./welcome";



gsap.registerPlugin(ScrollTrigger);
const hero = document.querySelector<HTMLElement>("[data-hero]");

if (hero) {
  // before
requestAnimationFrame(() => hero.classList.add("is-in"));

// after
afterWelcome(() => requestAnimationFrame(() => hero.classList.add("is-in")));
  const video = hero.querySelector<HTMLVideoElement>("[data-hero-video]")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  requestAnimationFrame(() => hero.classList.add("is-in"));

  // ?hero=3d: no film; the live 3D blocks of the Meet story stand in the hero instead.
  const threeD = document.documentElement.dataset.heroMode === "3d";
  if (!reduced && !saveData && !threeD) {
    video.src = innerWidth <= 760 ? video.dataset.srcSmall! : video.dataset.srcLarge!;
    video.preload = "auto";
    // Plays only while the hero is on screen and the tab is visible; resumes where it left off.
    let started = false, onScreen = true;
    const sync = () => {
      if (!started) return;
      if (onScreen && !document.hidden) video.play().catch(() => {});
      else video.pause();
    };
    video.addEventListener("canplaythrough", () => setTimeout(() => {
      video.play().then(() => { started = true; hero.classList.add("is-playing"); sync(); }).catch(() => {});
    }, 900), { once: true });
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(hero);
    document.addEventListener("visibilitychange", sync);
    video.load();

    // Mobile: the "next" arrow scrolls the hero actions horizontally to reveal more.
    const next = hero.querySelector<HTMLButtonElement>(".hero-next");
    const actions = hero.querySelector<HTMLElement>(".hero-actions");
    if (next && actions) {
      next.addEventListener("click", () => {
        actions.scrollBy({ left: 220, behavior: "smooth" });
      });
    }

    // Leaving the hero: the image settles back and dims; the copy lifts away.
    gsap.timeline({ scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } })
      .to("[data-hero-media]", { yPercent: 22, ease: "none", force3D: true }, 0)
      .to("[data-hero-copy]", { yPercent: -18, opacity: 0, ease: "none" }, 0);
  }
}
