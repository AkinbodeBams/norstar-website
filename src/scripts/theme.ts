// Theme switching: a circular reveal grows from the toggle (View Transitions API);
// browsers without it crossfade colours. The browser toolbar colour follows along.
const TOOLBAR = { dark: "#041e3b", light: "#f4f4f1" } as const;
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function syncToolbar() {
  const theme = root.dataset.theme === "light" ? "light" : "dark";
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.append(meta); }
  meta.content = TOOLBAR[theme];
}

function apply(next: "light" | "dark") {
  root.dataset.theme = next;
  try { localStorage.setItem("norstar-theme", next); } catch {}
  syncToolbar();
  document.dispatchEvent(new CustomEvent("themechange", { detail: next }));
}

for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-theme-toggle]")) {
  const update = () => {
    const light = root.dataset.theme === "light";
    link.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    const path = location.pathname.replace(/^\/light(?=\/|$)/, "") || "/";
    // No #hash here: the smooth-scroll library would treat it as an in-page jump.
    link.href = light ? path : `/light${path === "/" ? "/" : path}`;
  };
  link.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation(); // keep scroll position exactly where the reader is
    const next = root.dataset.theme === "light" ? "dark" : "light";
    const r = link.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const done = () => { apply(next); update(); };
    if (reduced.matches || !("startViewTransition" in document)) {
      root.classList.add("theme-fading");
      done();
      setTimeout(() => root.classList.remove("theme-fading"), 700);
      return;
    }
    root.classList.add("theme-switching");
    const vt = (document as Document & { startViewTransition: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } }).startViewTransition(done);
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 900, easing: "cubic-bezier(0.65, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    });
    vt.finished.finally(() => root.classList.remove("theme-switching"));
  });
  update();
}
syncToolbar();
