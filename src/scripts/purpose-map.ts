// Load this independent illustration only as the purpose section approaches.
const map = document.querySelector<HTMLElement>('[data-purpose-map]');
if (map && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let start: (() => void) | undefined;
  const near = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    near.disconnect();
    void import('./purpose-map-scene').then(({ createPurposeMap }) => {
      start = createPurposeMap(map);
      start();
    }).catch(() => { /* The HTML illustration remains available. */ });
  }, { rootMargin: '400px 0px' });
  near.observe(map);
}
