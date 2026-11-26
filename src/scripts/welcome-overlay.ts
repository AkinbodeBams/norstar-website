import { gsap } from "gsap";

const overlay = document.getElementById("welcome-overlay");
const root = document.documentElement;

function finish() {
  root.classList.remove("is-welcome");
  window.dispatchEvent(new CustomEvent("welcome:done"));
}

if (!overlay) {
  finish();
} else if (location.hash.length > 1) {
  // A direct link to a section (e.g. /products/x/?form=enquiry#enquiry) is not a
  // fresh opening of the site, so there should be no "loading" state. Skip the
  // welcome overlay entirely and go straight to the section.
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.display = "none";
  finish();
} else {
  const mark = overlay.querySelector(".welcome-mark");
  const logo = overlay.querySelector(".welcome-logo");
  const shine = overlay.querySelector<HTMLElement>(".welcome-shine");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIN_DISPLAY = reduced ? 300 : 1600;
  const MAX_DISPLAY = 6000;
  const start = performance.now();
  let leaving = false;

  if (reduced) {
    gsap.set(logo, { opacity: 1 });
  } else {
    gsap.timeline({ defaults: { ease: "power3.out" } })
      .fromTo(logo, { opacity: 0, scale: 0.92, y: 8 }, { opacity: 1, scale: 1, y: 0, duration: 1.1 })
      // one gold light sweep across the logo shape
      .fromTo(shine, { backgroundPosition: "160% 0" }, { backgroundPosition: "-60% 0", duration: 1.4, ease: "power2.inOut" }, 0.5);
    // a slow, quiet breath while the page loads
    gsap.to(mark, { scale: 1.03, duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.2 });
  }

  function leave() {
    if (leaving) return;
    leaving = true;
    gsap.killTweensOf(mark);
    const out = gsap.timeline({
      onComplete: () => {
        overlay!.setAttribute("aria-hidden", "true");
        overlay!.style.display = "none";
        finish();
      },
    });
    if (reduced) out.to(overlay, { opacity: 0, duration: 0.2 });
    else out
      .to(mark, { scale: 1.12, opacity: 0, duration: 0.7, ease: "power2.in" })
      .to(overlay, { opacity: 0, duration: 0.8, ease: "power2.inOut" }, "-=0.35");
  }

  const loaded = document.readyState === "complete"
    ? Promise.resolve()
    : new Promise<void>((res) => addEventListener("load", () => res(), { once: true }));
  const minWait = new Promise<void>((res) =>
    setTimeout(res, Math.max(0, MIN_DISPLAY - (performance.now() - start))));

  Promise.all([loaded, minWait]).then(leave);
  setTimeout(leave, MAX_DISPLAY);
}