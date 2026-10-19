import { FILM_LINE_STARTS, filmTime } from '../content/story';

// No canvas, frame decoding, scroll listener or animation loop for the mobile film.
const mobile = matchMedia('(max-width: 899px), (pointer: coarse)');
for (const host of document.querySelectorAll<HTMLElement>('[data-mobile-film]')) {
  const section = host.closest<HTMLElement>('[data-film]')!;
  section.dataset.mobileInline = String(mobile.matches);
  if (!mobile.matches) continue;
  section.setAttribute('aria-labelledby', 'mobile-meet-title');
  const video = host.querySelector<HTMLVideoElement>('[data-inline-video]')!;
  const surface = host.querySelector<HTMLElement>('[data-film-surface]')!;
  const start = host.querySelector<HTMLElement>('[data-film-start]')!;
  const error = host.querySelector<HTMLElement>('[data-film-error]')!;
  const captions = [...host.querySelectorAll<HTMLElement>('[data-video-caption]')];
  const starts = FILM_LINE_STARTS.map(filmTime);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  let visible = false, hovered = false, keyboardHeld = false, explicitPlay = false;
  let blocked = false, loading = false, failed = false, active = 0;
  const held = new Set<number>();
  const suspended = () => hovered || keyboardHeld || held.size > 0;
  const needsStart = () => blocked || (!explicitPlay && (reduced.matches || !!connection?.saveData));
  video.muted = true;
  video.loop = true;
  video.defaultPlaybackRate = video.playbackRate = 1.5;
  surface.tabIndex = 0;
  surface.setAttribute('role', 'button');
  surface.setAttribute('aria-describedby', 'mobile-film-description');

  function updateControl() {
    start.hidden = failed || !needsStart();
    surface.setAttribute('aria-label', needsStart() ? 'Play the BlockForge film' : 'Hold to pause the BlockForge film; release to resume');
  }
  async function play() {
    if (loading || failed || !visible || document.hidden || suspended() || needsStart()) return;
    loading = true;
    if (!video.getAttribute('src')) {
      video.src = video.dataset.src!;
      video.preload = 'auto';
    }
    try { await video.play(); }
    catch (reason) {
      if (reason instanceof DOMException && reason.name === 'NotAllowedError') blocked = true;
    } finally {
      loading = false;
      if (!visible || document.hidden || suspended() || needsStart()) video.pause();
      updateControl();
    }
  }
  function sync() {
    if (!visible || document.hidden || suspended() || needsStart()) video.pause();
    else void play();
    updateControl();
  }
  function allowPlayback() {
    explicitPlay = true;
    blocked = false;
  }
  surface.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    sync();
  });
  surface.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    sync();
  });
  surface.addEventListener('contextmenu', event => event.preventDefault());
  surface.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    held.add(event.pointerId);
    surface.setPointerCapture(event.pointerId);
    sync();
  });
  surface.addEventListener('pointerup', event => {
    held.delete(event.pointerId);
    if (needsStart()) allowPlayback();
    sync();
  });
  surface.addEventListener('pointercancel', event => {
    held.delete(event.pointerId);
    sync();
  });
  surface.addEventListener('lostpointercapture', event => {
    held.delete(event.pointerId);
    sync();
  });
  surface.addEventListener('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    keyboardHeld = true;
    sync();
  });
  surface.addEventListener('keyup', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    keyboardHeld = false;
    if (needsStart()) allowPlayback();
    sync();
  });
  surface.addEventListener('blur', () => { keyboardHeld = false; sync(); });
  // Assistive technology may activate the surface without pointer/key events.
  surface.addEventListener('click', () => {
    if (needsStart()) { allowPlayback(); sync(); }
  });
  video.addEventListener('timeupdate', () => {
    let next = 0;
    starts.forEach((time, i) => { if (video.currentTime >= time) next = i; });
    if (next === active) return;
    active = next;
    captions.forEach((caption, i) => { caption.dataset.active = String(i === active); });
  });
  video.addEventListener('error', () => {
    failed = true;
    error.hidden = false;
    surface.removeAttribute('role');
    surface.removeAttribute('tabindex');
    updateControl();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
    sync();
  }, { threshold: [0, 0.25] }).observe(video);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hovered = false; keyboardHeld = false; held.clear(); }
    sync();
  });
  addEventListener('pagehide', () => { hovered = false; keyboardHeld = false; held.clear(); video.pause(); });
  addEventListener('pageshow', sync);
  reduced.addEventListener('change', () => {
    if (reduced.matches) explicitPlay = false;
    sync();
  });
  updateControl();
}
