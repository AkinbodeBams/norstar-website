# Norstar website implementation

**Mobile inline-video preview (CURRENT on branch mobile-inline-video, 19 October 2026):** the owner requested a separate branch and live Cloudflare site to try normal video playback in Meet BlockForge on phones. This branch deploys only to Worker norstar-mobile-preview at https://norstar-mobile-preview.galaxysailor.workers.dev in galaxysailor@icloud.com. It has its own SESSION namespace (29d3af60b10947698f63ca678e999d70). The original Worker norstar-blockforge remains on rollback version 57458bb2-23c0-4c5c-8422-6d4727890afd. Baseline source snapshot on this branch: 3fb792c.

On coarse-pointer devices or initial widths below 900 px, the section uses a 25.04 s native H.264 video, 960 x 542, 24 fps, 3,772,209 bytes, encoded from all 601 approved desktop WebP frames. There is no pinned mobile track, canvas drawing, scroll seeking, image-frame fetching or render loop for this film. It plays muted and inline when at least 25% of the video is visible, pauses offscreen/hidden, runs at 1.5x speed and loops automatically. Hover or a finger hold pauses it; leaving/releasing resumes. Space/Enter held on the focused film provides the same keyboard interaction. Pointer cancellation and lost capture release the hold without blocking native vertical scrolling. There are no Pause/Replay buttons or visible Read Story disclosure. Captions follow video time. Reduced motion and Save-Data require a tap. Blocked autoplay exposes Play; failed video keeps the poster and product link. No-JS offers the poster and direct Watch link. A Tap to play overlay appears only when reduced motion, Save-Data or autoplay policy requires explicit playback. The full frame is shown without cropping. Desktop keeps the prior scroll renderer. Mode is selected at page load; touch landscape remains in mobile mode.

The film is served at /api/meet-film with explicit HTTP single-range delivery from the fixed approved asset (full/HEAD, 206, 416, suffix/open-ended ranges and If-Range). This corrects the static asset response that returned 200 for media range probes. Range behavior has a dedicated check: npx tsx scripts/verify-video-response.ts.

Files: src/pages/api/meet-film.ts, src/lib/video-response.ts, src/env.d.ts, src/components/MobileMeetFilm.astro, src/scripts/mobile-meet-video.ts, src/styles/mobile-meet.css, public/media/meet/mobile-inline.mp4. Existing BuildStory imports the mobile initializer before the original renderer, which skips the mobile section. Other page sections, product geometry, lighting and email behavior are unchanged. npm run deploy on this branch targets the preview; no production promotion is authorized by this experiment. Keep noindex until a domain is approved.

Verification: npm run check, npm run build, node scripts/verify-mobile-inline.mjs (390/768 touch, 1440 desktop; real media playback progression, zero mobile sequence requests, hold/release/cancel, hover, keyboard hold, looping/re-entry, reduced motion, Save-Data, blocked autoplay/video, no-JS). Reports/captures: artifacts/verification/mobile-inline/. These are Chromium browser checks, not physical iPhone/Pixel or native Safari acceptance. Native FigCraft sync is pending: no connected document session or running FigCraft control process was available. Existing cinematic sync debt also remains. Preview gallery: artifacts/previews/mobile-inline-video.html.

Cloudflare hosting (19 October 2026): deploy **this Downloads project** with `npm run deploy`; do not deploy the older Desktop copy. The Worker is `norstar-blockforge` in the verified `galaxysailor@icloud.com` account, pinned in `wrangler.jsonc`. Temporary address: https://norstar-blockforge.galaxysailor.workers.dev. The Cloudflare adapter replaces the historical Node setup below. `npm start` runs local Workers preview on 4323. Keep `SITE_URL` unset until the final indexing origin is approved. Configure mail with `npx wrangler secret put RESEND_API_KEY` and `npx wrangler secret put ENQUIRY_FROM`; neither is configured yet. Verify the deployment with `node scripts/verify-cloudflare.mjs https://norstar-blockforge.galaxysailor.workers.dev` (no real enquiries).

> **Cinematic edition (19 October 2026):** hero film, canvas scroll film, procedural catalogue models and an interactive range studio. See section 0 of the handoff. Paragraphs below that mention GLBs, the factory WebP hero or the seek-based Forge describe the previous edition.

Astro implementation of the supplied Norstar design, with real Three.js product meshes. The hero uses the user's supplied WebP factory photograph, copied without recompression, with an extended navy overlay in dark mode. The company logo, Manrope / Inter / IBM Plex Mono typography and navy/gold identity are retained. Light and dark routes are available.

Start with [the consolidated implementation handoff](docs/IMPLEMENTATION_HANDOFF.md), [AGENTS.md](AGENTS.md) and [current progress / next-session handoff](docs/PROGRESS.md). They record approved decisions, file map, native FigCraft nodes, reproduction commands and pending work.

## Run

```powershell
npm ci
npm run dev
```

Development: `http://127.0.0.1:4321/` and `/light/`.

Forge browser verification: `npm run verify:forge` (Chromium, both themes, 320/390/768/1440 px, seeking, anchors and fallback modes). Media preparation usage: `node scripts/prepare-forge.mjs <source.mp4> <ffmpeg.exe> [last-motion-frame]`. With no frame argument, script inspects and preserves source; adding reviewed frame index generates videos, posters and inspection metadata under `public/` and `artifacts/forge-film/`. Requires FFmpeg executable. Script refuses to overwrite existing outputs.

For the production build:

```powershell
npm run build
$env:HOST='127.0.0.1'
$env:PORT='4323'
npm start
```

The local production preview is `http://127.0.0.1:4323/`. The page is prerendered; the enquiry endpoint uses the Astro Node adapter. Keep the Node server when deploying the form, and add the actual deployment hostname to `security.allowedDomains` in `astro.config.mjs`.

## Page sequence and behaviour

1. Factory-photo hero, independent of the manufacturing animation.
2. Meet Norstar BlockForge: ten real GLBs on one parent ring, one turn per 20 seconds, stationary copy and camera. Mobile text precedes the ring.
3. The Forge: responsive scroll-controlled film, implemented 18 October 2026. It seeks a prepared 10.875 s video through four editorial chapters; reduced motion, short viewports, slow connections and video failure retain static content/posters. Process claims and strength pills stay hidden pending owner approval; reject particle effects.
4. Product range: five families / ten variants, real-mesh particle transitions, drag and button rotation, dimensions from the supplied pack. Family/size links resolve to real prerendered pages without JavaScript.
5. Norstar purpose: “Building a responsible supply chain.” links to the separate EPC page.
6. Enquiry: validation and server delivery handling, plus a direct email link; then the footer.

EPC pages: `/epc/` and `/light/epc/`. They explain Engineering, Procurement and Construction, with native stage links and routes back to BlockForge and the enquiry. Browser testing for this design revision is deferred at the user’s request.

Meet and product-range renderers and models load near their respective sections. Automatic motion pauses offscreen and when the document is hidden. Reduced motion uses still imagery and keeps product controls accessible. The decorative Meet ring is inert and excluded from keyboard navigation. Forge seeks video only near its section; reduced motion/no-JS retain static chapters and a poster. Blocked/slow fallback swaps from first to final poster at final chapter.

## SEO and crawl configuration

Set `SITE_URL` in the **build process environment** to the approved HTTPS origin (no credentials, path, query or fragment), then rebuild. This config does not read `SITE_URL` from `.env`. No production domain is assumed. Separately configure the deployment hostname in `security.allowedDomains`; SITE_URL does not change that trust boundary.

Configured builds include absolute canonical/share URLs, the unchanged factory hero image, minimal Norstar Organization JSON-LD and a 12-URL sitemap (home, EPC, ten products). Light routes canonicalise to their matching default routes. Product titles/descriptions use existing names and dimensions.

Without SITE_URL, all pages emit `noindex, nofollow`, robots disallows crawling, and the sitemap is empty. Origin-dependent tags and JSON-LD are omitted. This prevents accidental indexing; it is **not access control**. Rebuild with the real origin before launch. The favicon remains the existing supplied SVG; app icons and wider launch audits remain pending.

## Enquiry connection still pending

The recipient is the user-supplied **info@norstarbf.com**. Set server-only `RESEND_API_KEY` and `ENQUIRY_FROM` using a verified sender in your Resend account. `.env.example` provides the names. Astro development reads `.env`; for production, inject these environment variables in the host (or run Node with `--env-file=.env`). No provider account was created and no real email was sent during verification.

Until those values exist, a valid submission returns HTTP 503 with a clear “not sent” message and retains the visitor's input. A successful UI confirmation requires an accepted provider response containing a receipt ID. The transport is isolated in `src/lib/enquiry-delivery.ts` if another mail service is preferred.

## Assets and verification

- Ten baked, mesh-only GLBs: `public/models/`; full export record: `export-manifest.json`.
- Supplied product PNGs copied unchanged: `public/products/`.
- Complete-ring fallback: `public/images/complete-ring-gold.png`, a transparent capture of the real GLB scene with the gold guide.
- Fonts are served locally; OFL licences are alongside them.
- `npm run check`, `npm run build`, `npm run verify:assets`, `npm run verify:browser`, `npm run verify:page`, `npm run verify:forge`, `npm run verify:enquiry`, `npm run verify:seo`.
- Set `PREVIEW_URL` to the running production server for browser checks. `verify:browser` defaults to development on 4321; `verify:page` defaults to production on 4323.
- `npm run verify:seo` checks the built crawl/metadata output and SITE_URL validation. Run after `npm run build`; optional argument can assert origin mode: `npm run verify:seo -- https://example.test`.
- Captures: `artifacts/previews/`. Reports: `artifacts/verification/` and `artifacts/forge-film/browser/results.json`.
- Build the capture gallery with `node scripts/build-preview-gallery.mjs`, then serve it separately with `python -m http.server 4324 --bind 127.0.0.1 --directory artifacts/previews`.
- [Progress](docs/PROGRESS.md), [motion and handoff](docs/MOTION_SYSTEM.md), [asset provenance and dimensions](docs/ASSETS.md).

The Three.js engine is a large lazy-loaded chunk, so the build reports a chunk-size advisory. It is not loaded with the initial hero or on a reduced-motion page.

Browser form checks intercept valid submissions so future verification cannot accidentally send mail after credentials are added. Direct endpoint checks use invalid requests; provider behaviour is verified through an injected mock transport.

The editable `Norstar — Website Design.figcraft` retains the earlier WebP hero, extended dark gradients, gold orbit and static Forge placeholder across desktop/mobile light/dark layouts. Native sync for the 18 October Forge film is blocked; no native edits were made. Native frames describe motion; website runs film scrubbing and WebGL ring motion. Older preview directories are historical references.

## Approved Blender product library

The approved PNG-derived finish is applied to all ten editable working models in `artifacts/product-library-v2/models/` and synchronised to the native design’s ring/range layouts. Open `artifacts/product-library-v2/index.html` for the collection. Reusable geometry/material/render properties and future interlock intake are documented in [PRODUCT_CREATION.md](docs/PRODUCT_CREATION.md), [the recipe](docs/product-library-v2.json) and [new-interlock.template.json](docs/new-interlock.template.json). Original source copies/references are preserved; maps are packed into the models. The production GLBs and range/ring fallbacks are synchronised to V2; supplied source PNGs remain preserved.
