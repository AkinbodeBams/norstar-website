// Hero: one orchestrated moment. The poster (the push-in's first frame) shows at
// once, the headline rises, then the camera pushes slowly into the press and holds.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);
const hero = document.querySelector<HTMLElement>("[data-hero]");
if (hero) {
  const video = hero.querySelector<HTMLVideoElement>("[data-hero-video]")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  requestAnimationFrame(() => hero.classList.add("is-in"));

  if (!reduced && !saveData) {
    video.src = innerWidth <= 760 ? video.dataset.srcSmall! : video.dataset.srcLarge!;
    video.preload = "auto";
    // Start: the video fades in over the identical poster frame (no cut).
    // End: the film plays at 1× to its last frame (slowing it stutters the ~16 fps footage)
    // while a decelerating CSS push-in starts just before, carrying the motion on to rest.
    const settle = () => hero.classList.add("is-settling");
    const play = () => {
      video.play().then(() => {
        hero.classList.add("is-playing");
        setTimeout(settle, Math.max(0, video.duration - video.currentTime - 0.5) * 1000);
      }).catch(() => {});
    };
    video.addEventListener("canplaythrough", () => setTimeout(play, 900), { once: true });
    video.addEventListener("ended", () => { settle(); hero.classList.add("is-held"); });
    video.load();

    // Leaving the hero: the image settles back and dims; the copy lifts away.
    gsap.timeline({ scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } })
      .to("[data-hero-media]", { yPercent: 22, ease: "none", force3D: true }, 0)
      .to("[data-hero-copy]", { yPercent: -18, opacity: 0, ease: "none" }, 0)
      .to(".hero-rail", { opacity: 0, ease: "none" }, 0);
  }
}
