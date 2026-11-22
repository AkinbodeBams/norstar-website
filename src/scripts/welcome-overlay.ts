// Welcome overlay: visible from first paint (CSS), reveals the brand, waits for the page
// to really finish loading (plus a minimum time), then dissolves.
import { gsap } from "gsap";

const overlay = document.getElementById("welcome-overlay");
const root = document.documentElement;

function finish() {
  root.classList.remove("is-welcome");
  window.dispatchEvent(new CustomEvent("welcome:done"));
}

if (!overlay) {
  finish();
} else {
  const q = (s: string) => overlay.querySelector(s);
  const card = q(".welcome-card");
  const logo = q(".welcome-logo");
  const rule = overlay.querySelectorAll(".welcome-rule i");
  const dot = q(".welcome-rule b");
  const tagline = q(".welcome-tagline");
  const sub = q(".welcome-sub");
  const bar = q(".welcome-progress-bar");

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIN_DISPLAY = reduced ? 400 : 1800; // ms the brand stays up, even on fast connections
  const MAX_DISPLAY = 6000;                 // never trap the visitor
  const start = performance.now();
  let leaving = false;

  // ---- Intro (the overlay itself is already visible via CSS) ----
  if (reduced) {
    gsap.set([card, logo, rule, dot, tagline, sub], { opacity: 1, clearProps: "transform" });
    gsap.set(bar, { width: "100%" });
  } else {
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.fromTo(card, { y: 24, opacity: 0, scale: 0.98 }, { y: 0, opacity: 1, scale: 1, duration: 1 })
      .fromTo(logo, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.9 }, 0.2)
      .fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.9, transformOrigin: "center" }, 0.5)
      .fromTo(dot, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.6 }, 0.7)
      .fromTo(tagline, { opacity: 0, y: 12, letterSpacing: "0.38em" },
        { opacity: 1, y: 0, letterSpacing: "0.26em", duration: 1 }, 0.7)
      .fromTo(sub, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.8 }, 1);

    // Progress creeps toward 85%, then completes when the page is truly ready.
    gsap.to(bar, { width: "85%", duration: 3, ease: "power1.out", delay: 0.3 });
  }

  // ---- Exit ----
  function leave() {
    if (leaving) return;
    leaving = true;

    gsap.to(bar, { width: "100%", duration: 0.35, ease: "power2.out" });

    const out = gsap.timeline({
      delay: 0.3,
      onComplete: () => {
        overlay!.setAttribute("aria-hidden", "true");
        overlay!.style.display = "none";
        finish();
      },
    });

    if (reduced) {
      out.to(overlay, { opacity: 0, duration: 0.2 });
    } else {
      out
        .to(card, { y: -16, opacity: 0, scale: 1.02, duration: 0.6, ease: "power2.in" })
        .to(overlay, { opacity: 0, backdropFilter: "blur(0px)", duration: 0.9, ease: "power2.inOut" }, "-=0.2");
    }
  }

  // Ready = window load + minimum display time (or the hard cap, whichever is first).
  const loaded = document.readyState === "complete"
    ? Promise.resolve()
    : new Promise<void>((res) => window.addEventListener("load", () => res(), { once: true }));

  const minWait = new Promise<void>((res) =>
    setTimeout(res, Math.max(0, MIN_DISPLAY - (performance.now() - start)))
  );

  Promise.all([loaded, minWait]).then(leave);
  setTimeout(leave, MAX_DISPLAY);
}