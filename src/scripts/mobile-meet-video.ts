import { FILM_LINE_STARTS, filmTime } from '../content/story';

// Choose once per page load, including touch devices in landscape. No canvas, image
// decoding, scroll listener or animation loop is involved in the mobile film.
const mobile = matchMedia('(max-width: 899px), (pointer: coarse)');
for (const host of document.querySelectorAll<HTMLElement>('[data-mobile-film]')) {
  const section = host.closest<HTMLElement>('[data-film]')!;
  section.dataset.mobileInline = String(mobile.matches);
  if (!mobile.matches) continue;
  section.setAttribute('aria-labelledby', 'mobile-meet-title');
  const video = host.querySelector<HTMLVideoElement>('[data-inline-video]')!;
  const toggle = host.querySelector<HTMLButtonElement>('[data-film-toggle]')!;
  const error = host.querySelector<HTMLElement>('[data-film-error]')!;
  const captions = [...host.querySelectorAll<HTMLElement>('[data-video-caption]')];
  const starts = FILM_LINE_STARTS.map(filmTime);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  let visible = false, userPaused = false, explicitPlay = false, blocked = false, loading = false, active = 0;
  video.muted = true;
  toggle.hidden = false;

  function updateButton() {
    toggle.textContent = video.ended ? 'Replay film' : video.paused ? 'Play film' : 'Pause film';
    toggle.setAttribute('aria-label', video.ended ? 'Replay the BlockForge film' : video.paused ? 'Play the BlockForge film' : 'Pause the BlockForge film');
  }
  async function play() {
    if (loading || !visible || document.hidden || userPaused || video.ended || blocked) return;
    if (!explicitPlay && (reduced.matches || connection?.saveData)) return;
    loading = true;
    if (!video.getAttribute('src')) {
      video.src = video.dataset.src!;
      video.preload = 'auto';
    }
    try { await video.play(); }
    catch (reason) {
      // Leaving the viewport can interrupt a pending play; only a policy rejection
      // requires a tap. A media error is handled by the error event.
      if (reason instanceof DOMException && reason.name === 'NotAllowedError') blocked = true;
    } finally {
      loading = false;
      if (!visible || document.hidden || userPaused) video.pause();
      updateButton();
    }
  }
  function sync() {
    if (!visible || document.hidden) video.pause();
    else void play();
  }
  toggle.addEventListener('click', () => {
    if (!video.paused) {
      userPaused = true;
      video.pause();
    } else {
      userPaused = false;
      explicitPlay = true;
      blocked = false;
      if (video.ended) video.currentTime = 0;
      void play();
    }
  });
  video.addEventListener('timeupdate', () => {
    let next = 0;
    starts.forEach((time, i) => { if (video.currentTime >= time) next = i; });
    if (next === active) return;
    active = next;
    captions.forEach((caption, i) => { caption.dataset.active = String(i === active); });
  });
  for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, updateButton);
  video.addEventListener('error', () => {
    error.hidden = false;
    toggle.hidden = true;
    blocked = true;
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
    sync();
  }, { threshold: [0, 0.25] }).observe(video);
  document.addEventListener('visibilitychange', sync);
  addEventListener('pagehide', () => video.pause());
  addEventListener('pageshow', sync);
  reduced.addEventListener('change', () => {
    if (reduced.matches) { userPaused = true; video.pause(); }
  });
  updateButton();
}
