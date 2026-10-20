# Norstar — current design and implementation handoff

## 0. Cinematic edition — 19 October 2026 (CURRENT; supersedes sections 2–9 where they conflict)

**Stage B follow-up 2: no skipping on the first scroll into section 2 (20 October 2026, version 692944f1-5203-4429-80f8-ad4c9b8af13e on norstar-continuous-3d).** Owner report: on a first visit or refresh, scrolling from the hero into the Meet story skipped (blocks hanging → already scattered → another frame) until the next section; normal afterwards. Cause: the live 3D was not ready when the visitor arrived, so the placeholder still stepped from beat to beat, and the live view then jumped to the scroll position. Fixes: (1) the procedural textures are baked once, lossless and pixel-identical (`scripts/bake-textures.mjs` → `public/textures/*.webp`, 711 KB), and loaded instead of painted at run time (painting took 3–8 s); painting stays as the fallback. (2) The story's 3D set-up starts once the page has loaded and gone idle, not at the first scroll (on reload/back-forward it waits for the restored scroll position first). (3) While the 3D is not live and the visitor scrolled in from above, the placeholder holds the first still (blocks hanging); when the view goes live in the opening beats it starts from that still and plays forward to the scroll position instead of jumping (`CATCH_UP` 0.3, in build-story.ts and film-scene.ts; landing by reload/link seeks as before). Remaining limit: on this Intel UHD 620 the 3D stage's environment-light shaders take ~4 s to compile (async) after load, so a visitor who scrolls straight down reaches section 2 ~2–3 s before it is live (they see the first still, then the fall plays); first visits still show a few 150–350 ms hitches while shaders compile in the GPU process; a reload with Chrome's shader cache warm is much smoother. Note for builds: stop the local `astro preview` before `npm run build` (it locks dist/ on Windows; a failed build left earlier test rounds on a stale bundle).

**Stage B follow-up: smooth scroll into the story (20 October 2026, version 468f7998-e839-4c3c-9b1a-34cc2571241b on norstar-continuous-3d; supersedes da28c5ef).** Owner report: scrolling into the 3D hung on a first visit, then (da28c5ef) the whole first-run scroll broke. Diagnosis by recording a real first visit (fresh profile, visible browser, every painted frame + scroll position + CPU profile; `scripts/first-visit.mjs`, `scripts/first-visit-profile.mjs`): since Stage B the story could not go live until the whole neighbourhood and city were built, compiled and uploaded, and da28c5ef's "wait for a scroll pause" gates postponed that setup while the visitor scrolled (3D live only ~22 s in, at 2/3 of the story, with 0.5–1 s freezes). Now: the gates are gone; the story goes live with the hanging blocks and the first house only (Stage A's cost), and the neighbourhood and city build afterwards into a hidden group, are compiled and uploaded off screen a few objects at a time in a scratch scene lit by copies of the same lights (identical shader variants), and are revealed only when ready (`bringIn`/`loadEstate` in film-scene.ts). Landing past the first house (reload, link, scroll restore) builds them before going live, so the first frame is right. The decorative WebGPU atmosphere loads last, 2.5 s after the story is live. Live, fresh first visit, steady scroll: no stalls on the way in, all paint gaps < 150 ms there, 3D live ~8 s after scrolling starts, city ready ~6 s later; one 0.47 s gap mid-story (≈0.49) in one of two runs. Load checks pass.

**Continuous 3D, Stage B: from one block to a city (20 October 2026, feat/continuous-3d, version 954d33e7-45b6-4c5a-8aa4-80dc78d644b0 on norstar-continuous-3d only; rollback point is Stage A c6af5d6e-f6cc-4e15-9e0e-22f3d4aab62f).** Second of the three stages. The owner redirected mid-stage: the story must show infrastructure, not only housing, and corrected product use: **Lebanese hollow blocks are wall blocks (single/double masonry, load-bearing), never roofing; a bungalow's roof is roofing sheets on timber trusses straight onto the walls, no concrete slab** (memory + `docs/IMPLEMENTATION_HANDOFF.md`). Story now: blocks fall → first building's 9-inch hollow-block walls → timber trusses → render, windows, door → long-span sheet roof → square-paver compound, stone-dust wall, interlock apron → a walled neighbourhood (bungalows, duplexes, a terrace, one building still in exposed blocks under scaffolding) → I-shape paver roads with interlock-block kerbs and U-channel drains → hollow-block boundary wall, gatehouse, sliding gate → out to a city at work (`catalogue/city.ts`): expressway with I-shape paver walkways, cable-stayed bridge over the lagoon, transport terminal with buses on a paver forecourt, hospital with a paver car park, glass towers, mid-rises, and a tower whose concrete frame is being infilled with Lebanese hollow-block walls under a tower crane, while a Norstar BlockForge truck (logo livery from `/images/norstar-logo-dark.svg`) carries pallets of hollow blocks from the gate to that site → high aerial at dusk (windows, lamps, towers lit; story-only light, eased back for the Standards hand-off) → the one block. Captions (`STORY_LINES`): "It starts with a single block." / "Hollow blocks raise the walls." / "Then it becomes a building." / "A neighbourhood rises around it." / "Interlocking pavers lay the roads." / "Then terminals, hospitals, bridges and towers." / "From one block to a city." + "All it takes is a block." Product labels (HTML, live view only, catalogue names only — no bricks; owner to confirm if they sell bricks) are pinned to the scene per beat (`TAGS` in film-scene.ts; one at a time on phones). Track 1250vh desktop / 1150vh phone. Files: `catalogue/estate.ts` (plan, merged rising buffers, shader patches growPatch/layPatch/spreadPatch, Builder), `catalogue/city.ts`, film-scene.ts (keys, dusk, labels, cover test), `content/story.ts`, BuildStory.astro, global.css (`.story-tag`). Detail by tier (plots 18/8/6, towers 7/4/3, mid-rises 16/7/5, infill floors 4/2/2; real paver/block geometry only where close; city shadows high only). Performance fixes found on the UHD 620 (medium): the governor no longer switches shadows off (that recompiled every program: 2.7–7 s freezes) — it softens them and halves the map instead; the shadow pre-compile now uses each mesh's real depth material and instanced variant; buffers are uploaded at load by a zero-scissor draw (a render-target draw compiled other variants: 5 s freeze); Standards prepares itself once the story is live; the particle field and atmosphere pause while the story's ground covers the whole screen (`bus.covered`); Batch skips settled items. Production build, headed, auto tier (medium): whole page 44.8 fps (Stage A recorded 49.7 with a much lighter scene); early beats ~60, city beats ~27–40; one-off ~0.8 s hitch when Standards compiles. Checks: `scripts/estate-frames.mjs` (scene frames + cost per beat), `scripts/story-live.mjs` (labels + captions live), `scripts/fps-by-beat.mjs` (frame times binned by story progress + long tasks). Not tested on a physical phone, Safari or a high-end GPU. FigCraft not synced. Disk C: was nearly full during this work (0.3–3 GB free).

**Continuous 3D, Stage A: load fixes (20 October 2026, feat/continuous-3d, version c6af5d6e-f6cc-4e15-9e0e-22f3d4aab62f on norstar-continuous-3d only).** First of three owner-approved stages (A load fixes + Find us move, B Lagos estate, C scroll map drill-down; each deployed to the preview for the owner to check before the next). Changes: (1) Story stills are now the 3D canvas alone, read back by `window.__story.still(p)` in capture mode (`scripts/capture-story-stills.mjs`), so no headline or caption can be baked in. No still is in the markup (`data-beats` on the section). `build-story.ts` adds them once the tier is known: all eight on the static tier; on WebGL tiers one lazy placeholder for the nearest beat, removed after the live view's first frame. (2) Captions: with `.js` only the active line shows, from the first paint; the outgoing line clears in 0.18 s before the next fades in, so two never overlap. (3) Landing mid-story: progress is seeded from the ScrollTrigger (creation, refresh, pageshow), the view's first frame is drawn at that progress, every program is compiled up front (everything made visible for the compile), and a jump of more than 0.08 seeks instead of gliding. (4) `site.ts` re-lands `/#section` after load when arriving from another page (the browser's own jump lands short before the pinned tracks get their height). (5) Find us now sits above the enquiry. Debug hooks: `?debug` exposes `window.__story.state()/snapshot()` and `stage.snapshot()`. Check: `node scripts/verify-load.mjs [base]` (Slow 4G + 4× CPU sampling, reloads at 25/50/75/100 % with 4× CPU, link landings incl. /epc/ → /#enquiry, static tier; `ONLY=slow,reload,links,static`). Results in artifacts/verification/load/ (report-before.json, report-live-before.json, report-after.json, report-live-after.json). Before the fix the live site showed stills before the tier was known, left all 8 in the DOM after live, overlapped captions mid-change and landed /epc/ → /#enquiry ~16,800 px short. The empty mid-story landing could not be reproduced in desktop Chromium (reloads already showed the right state); the seed/compile/seek changes and the 0 ms blank-time check cover it. Not tested on a physical phone or Safari. FigCraft not synced (Find us order).

**Continuous 3D (CURRENT on branch feat/continuous-3d, 20 October 2026):** a fourth branch, cut from threejs-scroll (0de0b2e), deployed only to a new Worker for comparison: https://norstar-continuous-3d.galaxysailor.workers.dev (Worker norstar-continuous-3d, own SESSION namespace ec438a7baa704999836f5f86ca25acd7, first version 2090c996-2d33-4917-9bbc-75fab65df1af). The other three Workers were not touched. Owner brief: keep the dark navy and make the page one continuous experience.
- Layers, back to front, all fixed: `.atmosphere` is the page background. It is a Shaders (shaders.com, WebGPU) canvas, `src/scripts/stage/atmosphere.ts`, over a CSS twin in global.css (`--atmo-*`) tuned to average #03173a. The Shaders runtime is ~700 KB gzipped and loads only after the first scroll, touch or key, on high/medium tiers with WebGPU. Next comes the hero film (`z -3`, mask-dissolved, no navy band), then `.ambient` particles (transparent, now over the hero; `is-covered` removed; dust gathers round the active 3D block via `stage/bus.ts`), then `.stage3d`. That is one shared three.js renderer (`stage/stage.ts`) for the story and Standards. It draws only the view on screen, only when its image changes, on a transparent clear. Range studio and map keep their own canvases.
- Story (`catalogue/film-scene.ts`, beats `STORY` in content/story.ts): 950vh desktop and 880vh phone, ScrollTrigger progress, eased and damped. The camera follows Catmull-Rom spherical keys: in through the blocks, a ~42° orbit to eye level, an aerial view of the house and road, then onto one hollow block that lifts off the roof. The block is framed exactly as Standards' first block (`catalogue/handoff.ts`) while the street dissolves into the page; Standards (presence 2) then takes over seamlessly. The far street fades to alpha, not to a fog colour. Old first/last film stills removed. Static fallback: `public/media/story/{d,m}/beat-N.webp`, transparent, rendered from the high tier by `scripts/capture-story-stills.mjs`. They show until the live view's first frame, and always on the static tier.
- Look (`catalogue/look.ts`, applies to story, Standards and range, owner-requested change to the approved lighting): AgX, exposure 0.95, RoomEnvironment 0.3, low hemisphere, one warm key with soft PCF shadows, a cool rim. Concrete is MeshPhysicalMaterial with a roughness map; stone-dust is darker and coarser, Lebanese paler and finer. Bevelled close-up blocks, thin mortar joints in walls, contact/footprint shadows on every tier, GTAO and faint bloom on high. Range colours read slightly warmer than before.
- Tiers (`stage/quality.ts`): detect-gpu with self-hosted `/gpu-benchmarks`, `?tier=` override, governor drops post → atmosphere → AO → shadows → particles → pixel ratio below ~50 fps. Reduced motion means static. Heavy 3D waits for the first interaction. `?hero=3d` swaps the hero film for the live blocks (html `data-hero-mode`).
- Verified (artifacts/verification/continuous/, gallery artifacts/previews/continuous-3d.html): astro check, build, live HTTP, real-GPU captures at 1440 and 390, background sampling (`scripts/verify-background.mjs`: boundaries ≤2/255, timeline 0/255), headed fps (`scripts/measure-fps.mjs`). This UHD 620 picks medium, ~50 fps vs ~39 for branch 3. Lighthouse (`scripts/lighthouse-compare.mjs`): mobile 65–67 vs 51–61, desktop 92–97 vs 90–93. Not tested on a physical phone, Safari or a high-end GPU. FigCraft not synced. Note: norstar-blockforge and norstar-mobile-preview now run versions b9c72225… and 0ec84ce8…, newer than the ones recorded below (from the "dormant particle field" commits on those branches, not from this branch).

**Particle background on all three Workers (20 October 2026):** the shared ambient particle field and section reveals (originally 9ceb854 on threejs-scroll) were cherry-picked onto the other two branches and deployed with owner approval. norstar-blockforge, from branch original-site (cut from snapshot 3fb792c), is version b73db7e0-db7c-40f3-bd13-e71fd89818b8; its previous version 57458bb2-23c0-4c5c-8422-6d4727890afd remains the rollback point. norstar-mobile-preview, from branch mobile-inline-video, is version a53b2d99-4afb-4690-ab16-04a8a3139ea6; its rollback point is c2d05bec-aa57-4de7-9707-e1d625211536. Live checks at 1440 and 390 found the field running, reveals firing, each site keeping its own Meet film and no console errors (artifacts/verification/particles-live/). These were Chromium checks, not tests on a physical phone.

**Three.js scroll preview (CURRENT on branch threejs-scroll, 20 October 2026):** a third branch and Worker for the owner to compare. Branched from mobile-inline-video. Live: https://norstar-threejs-preview.galaxysailor.workers.dev (Worker norstar-threejs-preview, own SESSION namespace 16cbc7691f234cb0a4292d72c97af811, version 2b43aa7e-4600-441b-b8f2-e39950ad5676). Two commits:
1. Shared, cherry-pickable to the other branches (9ceb854): `src/scripts/ambient.ts` is a WebGL particle field behind every section, drawn from the Find us map. It has a dotted surface that flows with scroll, gold dust and a constellation of vector lines. Each section sets its own mood (`MOODS`), and crossing into a section sends a gold sweep across the surface. It pauses while hidden and under `[data-ambient-cover]` films (`"coarse"` covers on touch devices only), and reduced motion draws one still frame. `site.ts` adds section reveals: headings wipe up from a mask and the copy follows in a stagger.
2. Exclusive to this branch: Meet BlockForge is the film's story rebuilt live in Three.js on every device (`src/scripts/catalogue/film-scene.ts`, beats `FILM3D` in `src/content/story.ts`, copy `FILM_LINES`). Seven catalogue products hang in dust, then fall and land. The walls, compound pavers, Lebanese slab, stone-dust wall and interlock apron follow. The camera pulls back while an interlocking road and junction are laid and two houses and a warehouse rise. There is no film frame loading and no mobile video. Track 667vh desktop and 600vh mobile. Fallback stills are the film's first and last frames.
The texture worker is now inlined (`?worker&inline` in geometry.ts). As a separate file it queued behind the hero video download and held the live scene back for about 25 s. It is now ready in about 8 s. This changes timing only, not the look.
Deploy caution: the Astro adapter writes `dist/server/wrangler.json` at build time, so run `npm run build` after editing `wrangler.jsonc` (the `npm run deploy` script does). An early deploy from a stale build overwrote norstar-mobile-preview. It was rolled back to c2d05bec-aa57-4de7-9707-e1d625211536 with the owner's approval.
Verified: astro check, build, live HTTP checks on both Workers, Playwright captures at 1440 and 390 (artifacts/verification/threejs-live/), and a scroll frame-time pass (about 16.8 ms average at 1440 and in 390 emulation, Intel GPU via ANGLE). These are not physical phone or Safari checks. FigCraft is not synced.

**Mobile inline-video preview (CURRENT on branch mobile-inline-video, 19 October 2026):** the owner requested a separate branch and live Cloudflare site to try normal video playback in Meet BlockForge on phones. This branch deploys only to Worker norstar-mobile-preview at https://norstar-mobile-preview.galaxysailor.workers.dev in galaxysailor@icloud.com. It has its own SESSION namespace (29d3af60b10947698f63ca678e999d70). The original Worker norstar-blockforge remains on rollback version 57458bb2-23c0-4c5c-8422-6d4727890afd. Baseline source snapshot on this branch: 3fb792c.

On coarse-pointer devices or initial widths below 900 px, the section uses a 25.04 s native H.264 video, 960 x 542, 24 fps, 3,772,209 bytes, encoded from all 601 approved desktop WebP frames. There is no pinned mobile track, canvas drawing, scroll seeking, image-frame fetching or render loop for this film. It plays muted and inline when at least 25% of the video is visible, pauses offscreen/hidden, runs at 1.5x speed and loops automatically. Hover or a finger hold pauses it; leaving/releasing resumes. Space/Enter held on the focused film provides the same keyboard interaction. Pointer cancellation and lost capture release the hold without blocking native vertical scrolling. There are no Pause/Replay buttons or visible Read Story disclosure. Captions follow video time. Reduced motion and Save-Data require a tap. Blocked autoplay exposes Play; failed video keeps the poster and product link. No-JS offers the poster and direct Watch link. A Tap to play overlay appears only when reduced motion, Save-Data or autoplay policy requires explicit playback. The full frame is shown without cropping. Desktop keeps the prior scroll renderer. Mode is selected at page load; touch landscape remains in mobile mode.

The film is served at /api/meet-film with explicit HTTP single-range delivery from the fixed approved asset (full/HEAD, 206, 416, suffix/open-ended ranges and If-Range). This corrects the static asset response that returned 200 for media range probes. Range behavior has a dedicated check: npx tsx scripts/verify-video-response.ts.

Files: src/pages/api/meet-film.ts, src/lib/video-response.ts, src/env.d.ts, src/components/MobileMeetFilm.astro, src/scripts/mobile-meet-video.ts, src/styles/mobile-meet.css, public/media/meet/mobile-inline.mp4. Existing BuildStory imports the mobile initializer before the original renderer, which skips the mobile section. Other page sections, product geometry, lighting and email behavior are unchanged. npm run deploy on this branch targets the preview; no production promotion is authorized by this experiment. Keep noindex until a domain is approved.

Verification: npm run check, npm run build, node scripts/verify-mobile-inline.mjs (390/768 touch, 1440 desktop; real media playback progression, zero mobile sequence requests, hold/release/cancel, hover, keyboard hold, looping/re-entry, reduced motion, Save-Data, blocked autoplay/video, no-JS). Reports/captures: artifacts/verification/mobile-inline/. These are Chromium browser checks, not physical iPhone/Pixel or native Safari acceptance. Native FigCraft sync is pending: no connected document session or running FigCraft control process was available. Existing cinematic sync debt also remains. Preview gallery: artifacts/previews/mobile-inline-video.html.

**Mobile performance rollback - 19 October 2026 (CURRENT):** the owner reported that the mobile worker update made the animation worse on phones. Cloudflare has been restored to the previous Downloads-project version 57458bb2-23c0-4c5c-8422-6d4727890afd at 100% traffic. The rejected version was 9cb2e386-7117-45f6-a4a7-0778b92357c4. The source uses the prior shared canvas film renderer again, including its original frame buffering and adjacent-section loading. The original mobile lag remains unresolved.

The rejected worker moved decoding/drawing off the main thread, reduced the full-frame buffer to twelve images with two concurrent loads, and capped progress messages at 30 Hz. Its synthetic page-frame and memory measurements did not establish visual film tracking or physical-phone smoothness. Do not treat those measurements or endpoint smoke checks as acceptance. Source and test scripts from the rejected change are archived in artifacts/archive/2026-10-19-rejected-mobile-worker/; existing mobile-film*.json reports and the performance gallery are historical evidence only. Verify actual displayed-frame progression under touch scrolling and network load before proposing another mobile change. Runtime rollback does not change the approved design; existing native cinematic sync remains pending.

**Cloudflare deployment setup (19 October 2026):** the owner explicitly selected `C:/Users/bbamz/Downloads/website-3` as the deployment source. The older Desktop copy must not be used for subsequent deploys. `wrangler.jsonc` pins the verified `galaxysailor@icloud.com` account (`a74f65be30c4977205ab033bac28d59f`) and Worker `norstar-blockforge`; temporary URL https://norstar-blockforge.galaxysailor.workers.dev. Astro Cloudflare replaces the Node adapter; pages prerender in Node, the enquiry runs on Workers with nodejs_compat. Its 16 KiB request cap is enforced for streamed bodies. `npm start` runs the local Workers preview on 4323; `npm run deploy` builds and deploys. Keep `SITE_URL` unset (noindex, empty sitemap) until a domain is approved. Set mail credentials with Wrangler secrets `RESEND_API_KEY` / `ENQUIRY_FROM`; live delivery remains unconfigured. Check `docs/PROGRESS.md` for the deployment receipt and live verification. This supersedes historical Node-only instructions below; the cinematic visuals, dark-only theme, geometry and lighting are unchanged.

The owner was not satisfied with the previous build and delegated a premium, cinematic redesign. Sections 1–15 below are kept as history; where they disagree with this section, this section wins. Full pre-rebuild source and docs: `artifacts/archive/2026-10-19-before-cinematic/`.

**Skills used:** `frontend-design` (Anthropic), `gsap-core` and `gsap-scrolltrigger` (GreenSock), installed globally via `npx skills add`.

**Page order:** fixed header → hero → Meet BlockForge (ring) → The Forge (scroll film) → press band → range studio → purpose → enquiry → footer.

| Area | Files | Notes |
| --- | --- | --- |
| Data | `src/data/products.ts`, `src/data/outlines.ts` | 14 products, 3 categories (hollow / interlocking / pavers); `family` ids unchanged for the enquiry API. |
| Geometry | `src/scripts/catalogue/geometry.ts` | Port of `block catalogue.html` (shapes, Lebanese cores, paver outlines, physics boxes, poses, canvas textures, colour tint). Units ≈ 115 mm. |
| Studio | `catalogue/studio.ts` | Renderer, RoomEnvironment, Neutral tone mapping, sun + warm rim, shadow floor, visibility-gated loop. |
| Range | `ProductRange.astro`, `scripts/range.ts`, `catalogue/range-studio.ts` | Orbit drag (touch keeps pan-y), idle drift, Single/Stack, knock-over with cannon-es, colour presets + custom picker, URL replaceState, enquiry seeding (family + product + colour). |
| Ring | `MeetBlockForge.astro`, `scripts/meet.ts`, `catalogue/ring.ts` | 14 models, radius 10.5, ortho camera, gold torus guide. |
| Hero | `Hero.astro`, `Header.astro`, `scripts/hero.ts` | Poster/video from owner film `hf_…101501…mp4`; 1820 and 1100 encodes. GSAP scrub parallax on exit. |
| Forge | `Forge.astro`, `scripts/forge-film.ts`, `content/forge-chapters.ts` | Canvas sequence from `hf_…064008…mp4` at 12 fps (1600 w desktop, 900 w mobile). |
| Press | `PressBand.astro` | Autoplay-in-view loop from `hf_…055328…mp4`. |
| Site | `scripts/site.ts`, `styles/global.css` | Lenis smooth wheel scrolling, header solid state, mobile menu overlay; variable Manrope/Inter (Fontsource woff2). |
| Stills | `scripts/capture-catalogue.mjs` → `public/catalogue/*.webp` | Transparent renders of the real models for reduced motion, no-WebGL and pre-load. Re-run after any geometry/lighting change (dev server must be running). |

Media preparation used the bundled FFmpeg (commands recorded in this session: libx264 CRF 20–25 faststart; libwebp q70–90). Source films are in `Downloads/for claude/`.

**Fallbacks:** reduced motion → poster hero, stacked Forge chapters with final frame, product stills, static ring still. No-JS → same, plus native product links. `html.js` gates the hero reveal.

**Verified this revision:** `astro check` 0 errors; production build; `verify:enquiry` (mock transport, no email sent); `verify:seo` (updated to 14 products / new OG image); Playwright captures at 1440, 768, 390 in dark and light (1440); scripted range interactions (category, type, size, colour, stack, knock-over); reduced-motion and no-JS fallbacks. Captures were made with SwiftShader software WebGL, not on real devices, Safari or Firefox.

**Revision 2 — 19 October 2026 (smoothness, theme, blending, stack scene):**
- *Lag fixes.* Measured a 1.5 s main-thread freeze at load (ring textures painted while the hero film started). Textures now paint in a worker (`catalogue/texture-recipes.ts`, `textures.worker.ts`; `loadTextures()` must be awaited before materials). Worst load stall is now ~230 ms (headless). The ring starts only near its section, in idle time. Shaders compile with `renderer.compileAsync` before first draw; the stack physics recording yields every 30 steps. The hero exit parallax translates only (no scale on the video layer).
- *Film.* Re-cut at every frame (289 per size: 1280 w desktop ≈11 MB, 720 w mobile ≈4.5 MB). Frames are fetched coarse-to-fine and decoded with `createImageBitmap`; the playhead eases toward scroll (light, frame-rate-independent catch-up) and blends adjacent frames; the film track is 440vh desktop / 400vh mobile (~3.4 screens of scroll; the owner found 820vh too slow, 19 Oct 2026); canvas backing store capped (DPR ≤ 1.25, ≤ 1920 px). Frames 79–103 (empty navy) are skipped. Track 460vh desktop / 400vh mobile.
- *Theme switch.* `scripts/theme.ts`: circular View Transition reveal from the toggle (crossfade fallback, instant for reduced motion); `<meta name="theme-color">` follows the theme (`#041e3b` / `#f4f4f1`), including the saved-theme inline script. The header now uses theme colours everywhere.
- *Light hero.* Until a light source image exists, light theme lifts the same media (`filter: brightness(1.32) saturate(.82) contrast(.92)`) under an ivory gradient (`.hero-shade-light`) with navy type. Swap in a real light poster/video when the owner supplies one.
- *Blending.* Hero bottom, Forge top and press bottom feather into the page background; purpose band fades in and out of the panel colour; the press footage opens from a rounded window to full bleed (GSAP scrub, clip-path).
- *Stack and knock scene* (`StackDrop.astro`, `scripts/stack-scroll.ts`, `catalogue/stack-scene.ts`): between Meet and the Forge. Five hollow catalogue blocks (sculpture pose) drop into place over the first 40% of scroll, hold, then fall using a cannon-es simulation recorded once on load (seeded, 60 fps, 4.2 s) and scrubbed by scroll, so it rewinds exactly. Camera shake comes from recorded impacts. 380vh desktop / 320vh mobile. Lines: “Stacked high.”, “Knocked down.”, “Still in one piece.” plus a note that it is a simulation. **The last line implies durability; owner approval needed.** Fallback still: `public/catalogue/stack.webp`.
- `scripts/capture-catalogue.mjs` also captures `stack.webp`; `ONLY=scenes` re-captures just ring and stack. Capture mode (`html[data-capture]`) disables smooth scrolling and idle motion.
- Verified: astro check, build, verify:seo, verify:enquiry, Playwright captures (1440 dark/light, 390 light), theme toggle mid-transition capture and toolbar colour, range interaction regression. Headless WebGL is software-rendered, so scroll frame timings there do not represent real GPUs; real-device smoothness still needs a check.

**Revision 3 — 19 October 2026 (build story; film removed):** supersedes the page order and Stack/Forge notes above.
- **Page order now:** header → hero → build story (`#meet-blockforge`) → press band → range → purpose → enquiry → footer. The mixing film (Forge) and the stack-and-knock scene are off the page at the owner's request "for now". Their source is in `artifacts/archive/2026-10-19-rev3-unused/` (files renamed `.bak`; restore by renaming and re-importing in `Home.astro`). Film frames remain in `public/media/forge/`.
- **Build story** (`BuildStory.astro`, `scripts/build-story.ts`, `catalogue/build-scene.ts`): one pinned 820vh (720vh mobile) WebGL scene. Beats by scroll: Meet copy + turning ring (0–0.10) → the 14 ring blocks fall out of the ring (0.10–0.24) → square split-face pavers ripple out with an I-shape interlocking path to the door (0.18–0.40) → hollow 9-inch blocks raise 11 courses with alternating corners, half blocks at a door and five windows (0.38–0.64) → Lebanese blocks between concrete ribs fill the slab, ring beam on top (0.64–0.76) → stone-dust fence with a gate and interlock kerbs (0.76–0.90) → camera finishes front-left on the house. Lines: “It starts with a single block.” / “Pavers and interlocks lay the ground.” / “Hollow blocks raise the walls.” / “Lebanese blocks fill the slab.” / “Stone-dust blocks close the yard.” / “From nothing to a home. All it takes is a block.” The approved Meet copy is the opening beat. Owner should confirm the product-use lines (for example, Lebanese blocks for slabs).
- Rendering: InstancedMesh batches (~1,500 placements), sorted by appearance so only blocks that have appeared are drawn; batches outside the moving window are skipped; textures pre-uploaded; shaders compiled async; DPR ≤ 1.25 with automatic drop to 1× if frames run long. Measured on Intel UHD 620 (real GPU via ANGLE D3D11 in headless Chromium): 56–60 fps average through the story, occasional single long frame.
- Fallbacks: `public/catalogue/house.webp` (finished house) and `ring.webp`; reduced motion and no-JS show the Meet copy, ring still, all six lines and the house still.
- **Bug fixes:** theme toggle no longer jumps the page (its href carried the URL `#hash`, which the smooth-scroll library treated as an in-page anchor; href now has no hash and the click stops propagation). Hero film fades in over its identical poster (1.4 s) and plays at 1× to its last frame; 0.5 s before the end a 2.6 s decelerating CSS push-in (scale 1.025) carries the motion to rest. (Slowing playbackRate was removed: the footage is ~16 fps in a 24 fps file, so slowed playback stuttered and read as breaking.)
- Capture tooling now uses the real GPU (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`); `ONLY=scenes` re-captures `house.webp`.

**Revision 4 — 19 October 2026 (new hero film, press band removed, Meet film pipeline):**
- Hero media replaced by the owner's clearer film (`Downloads/hf_20261018_102422_….mp4`, 1820×1136, 5 s): `public/media/hero/` posters and `push-1820/1100.mp4` re-encoded (CRF 19/22); previous hero files in `artifacts/archive/hero-v1/`.
- Press band removed from the page (`artifacts/archive/2026-10-19-rev3-unused/components/PressBand.astro.bak`). Page order: header → hero → Meet BlockForge story → range → purpose → enquiry → footer.
- Meet BlockForge now has two renderers in `BuildStory.astro`: the generated film (scroll-scrubbed canvas, `scripts/meet-film.ts`) when `public/media/meet/meta.json` exists, otherwise the 3D build story. Prepare a film with `node scripts/prepare-meet-film.mjs <video>`. Story beats live in `src/content/story.ts` (a tiny module, so three.js no longer loads eagerly with the story script).
- Higgsfield: the Kling 3.0 film is **not generated yet**. The Plus plan (73.25 credits) is on a free trial, and Higgsfield blocks CLI and connector generations during the trial; no credits were spent. The recipe (start frame from `ref-seven-blocks.png` via GPT Image 2.5, then Kling 3.0 pro 10 s silent), prompts and website steps are in `artifacts/kling/PROMPTS.md`. Budget agreed with the owner: keep at least 20 credits.

**Revision 5 — 19 October 2026 (Kling film live in Meet BlockForge):**
- The owner generated the film on higgsfield.ai (Kling 3.0, 10 s, 1912×1080, 24 fps, 241 frames) from the recipe in `artifacts/kling/PROMPTS.md`. Source kept at `artifacts/kling/meet-film-kling3.mp4`; frames prepared with `scripts/prepare-meet-film.mjs` into `public/media/meet/`. Frame quality was raised to match the hero after owner feedback: desktop at the film's full 1912 px width, WebP q76 (≈18 MB); mobile 960 px, q72 (≈7.3 MB); loaded coarse-to-fine so scrubbing works immediately. The canvas renders at up to 1.5× density (≤1920 px), uses high-quality scaling, blends neighbouring frames only while moving, and snaps to a single real frame at rest. Production on Intel UHD 620 unchanged: 57 fps, worst frame 217 ms.
- Meet BlockForge now renders film mode. Scroll is mapped to film time piecewise (`FILM_MAP` in `src/content/story.ts`): the still moment after landing (1.6–3.8 s) is compressed, and each build beat gets room. Film lines follow the footage's order: “It starts with a single block.” / “Hollow blocks raise the walls.” / “Pavers fill the compound.” / “The roof slab goes on.” / “Stone-dust walls and interlocks finish the street.” / “From nothing to a home. All it takes is a block.” The 3D story keeps its own lines for fallback use.
- Light theme: the film section is a dark stage in both themes (`stage-dark`, `--page-bg` token); 26vh fades at its top and bottom blend into the page colour. On tall screens, the canvas fills above and below the frame with colours sampled from the film's own top and bottom rows and feathers the frame edges, so there is no visible box.
- Performance: the range studio warms up in idle time about 6 s after load (after the hero film) and splits its setup across frames, so its one-off cost never lands mid-scroll. Production build on Intel UHD 620: 57 fps average from the hero through the film into the range, worst frame 217 ms (was 983 ms). Dev-server measurements overstate first-use costs because Vite compiles modules on demand.
- **Approved product lighting — do not change without the owner:** RoomEnvironment PMREM at `environmentIntensity` 0.3, hemisphere `0xf4f6ff`/`0x6d6150` at 1.05, sun 2.1, gold rim 1.3, Neutral tone mapping (`catalogue/studio.ts`). A brief swap to hemisphere-only fill was rejected by the owner and reverted; product stills were re-rendered under the approved lighting.
- Reduced motion and no-JS: Meet copy, the six lines and `public/media/meet/last.webp`.
- Higgsfield credits: the generation was done by the owner on the website, so this session spent none.

**Revision 6 — 19 October 2026 (Meet film extended: house → street):** supersedes the frame count, lines and track height in Revision 5.
- The owner extended the film with two Kling 3.0 clips generated from keyframes, so the house never changes: clip A (5 s, `hf_20261019_091513_…mp4`) pulls the camera back from `start-roads.png` (the film's real last frame) to `keyframe-pullback.png` (that frame shrunk and outpainted with Nano Banana Pro); clip B (10 s, `hf_20261019_092138_…mp4`) holds the camera while an interlock road with a T-junction is laid and two houses and a warehouse rise, ending on `keyframe-roads.png`. All in `artifacts/kling/`. A first single-clip attempt (`hf_20261019_083905_…mp4`) was rejected: it broke the boundary wall and added a roof slab.
- The three clips are joined (first frame of A and B dropped: they repeat the previous last frame) into 601 frames / 25 s at 1912×1080, then run through `scripts/prepare-meet-film.mjs`. Join command: ffmpeg `[0]scale=1912:1080,setpts=N/24/TB; [1],[2] select='gte(n,1)',scale=1912:1080,setpts=N/24/TB; concat=n=3`, x264 CRF 10, `-vsync passthrough`.
- Player memory: decoded desktop frames are ~8 MB each, so `meet-film.ts` now keeps every frame compressed, decodes full-size frames only within ±16 of the playhead (3 decodes at a time, released beyond ±24), and keeps 480 px previews of every 4th frame (320 px on mobile) for fast scrubs. Peak decoded memory ≈ 50 full frames + 150 previews instead of every frame.
- Timing (`FILM_MAP`): the house build keeps its old pacing in the first 60% of the scroll; pull-back 0.6–0.68, road 0.72–0.86, buildings 0.86–0.95, finished street to 1. Track 667vh desktop / 600vh mobile (house part still ~3.4 screens). Lines: the first five are unchanged; then “From nothing to a home.” / “Interlocking pavers lay the road.” / “Then a street. All it takes is a block.” (the sub-line and range link moved to the last line). **Draft copy — owner to approve.** Copy shows where pavers are used, not loads or performance.
- Crop focus (`FILM_FOCUS`): screens narrower than 16:9 crop the frame's sides, and the street sits on the right of the later frames, so the crop stays centred on the house until frame 240 and then eases to 64% of the frame width by the end. Checked at 375×812 (street in frame through the road and street beats) and 1440×900 (whole street visible), dark theme, dev server.
- Reduced motion and no-JS: Meet copy, the eight lines and `last.webp`, which is now the finished street.

**Revision 7 — 19 October 2026 (Meet film sharpness while scrolling):** the frames were already as sharp as the source; the blur was the player drawing 480 px previews (320 px mobile) because full frames were not decoded in time. `FILM_MAP` runs some stretches (pull-back, road, street) at 100–225 film frames per second of reading-speed scroll, faster than 1912 px frames decode (~29 ms each).
- `meet-film.ts` now fetches around the scroll target first (every 3rd frame 96 ahead, then the gaps 48 ahead), then coarse-to-fine; decodes around the scroll target rather than the lagging playhead, ahead in the scroll direction; and adapts the decode stride to playhead speed (every frame below 40 f/s, every 2nd below 100, every 4th above, blending between them), reaching up to 0.35 s ahead. The frame the playhead stops on is always decoded exactly. Look, timing and copy unchanged.
- **Production bug fixed:** `BuildStory.astro` located `meta.json` from `import.meta.url`, which points into `dist/` after a build, so production builds silently served the 3D fallback instead of the film. It now uses `import.meta.glob` (still falls back to 3D when `public/media/meet/` is removed).
- Measured in a production build, headless Chromium with real GPU, after the range studio's warm-up, 40 Mbps (desktop 1440×900) / 20 Mbps + 4× CPU slowdown (mobile 390×844 @3×), old → new: previews on screen during reader-speed scroll 16–48% → 0–1% desktop, 33–37% → 6–8% mobile; time to a sharp frame after a jump 365–675 ms → 34–80 ms; worst frame 50–183 ms → 33–67 ms; no long tasks. Fast flings still briefly show previews (~15–20%).
- The 2–4 s stall about 6 s after load is fixed in Revision 8 below. Phones at 3× density show 960 px mobile frames upscaled ~1.8×; serving desktop frames to high-density phones would be sharper at about 2× the download.
- Production preview for checks: `.claude/launch.json` entry `norstar-prod` (port 4322).

**Revision 8 — 19 October 2026 (range studio warm-up stall):** the stall about 6 s after load was real, not a headless artefact. Headless Chromium here drives the real Intel UHD 620 through ANGLE/D3D11, and each run starts with a cold shader cache, as a first-time visitor does. The 217 ms real-hardware figure was most likely the studio's first visible frame (see below). The cause was the range studio's idle warm-up (`range.ts`, 6 s after load), all in one task:
- *GPU contention (~700 ms):* the texture worker's OffscreenCanvas painting (~70k shapes) is rasterised by the GPU process. It sent that work in ~100–330 ms flushes, which froze page frames, and the studio's new WebGL context waited behind it. `textures.worker.ts` now paints in batches of 600 shapes (`paintSteps` in `texture-recipes.ts`; same calls, same order, same random sequence). After each batch it reads back one pixel to wait for the GPU, then pauses 4 ms.
- *Synchronous shader links (~0.9–1.2 s):* `PMREMGenerator.fromScene` links its shaders on first use, and the GGX prefilter alone took 0.7–1 s. `studio.ts` `warmPmrem` first links the identical programs with `compileAsync` (KHR_parallel_shader_compile), so `fromScene` finds them ready. This uses PMREMGenerator internals of the pinned three 0.186.1 and skips itself if they change. Program keys were checked to match: `fromScene` compiles nothing new. Gotchas: the warm-up mesh needs a `position` attribute (it is part of the key), and the stand-in background material must not be disposed before `fromScene`, because disposing releases the shared program.
- *First visible frame (~200 ms):* the shadow pass's internal depth program was linked on the studio's first on-screen frame (`compileAsync` skips shadows). Draw-time GPU work then waited on program first-use read-backs. `studio.compile()` now also links identical depth-material stand-ins and runs each program's first use while the GPU queue is empty. `range-studio.ts` draws once offscreen during the warm-up. The render loop now starts only after warm-up, as it already did on the idle path. Before, a visitor already at the section saw stalling frames over the still image.
- Look unchanged, and verified: the worker textures are byte-identical to the original paint (all five textures, 0 differing bytes). Studio screenshots of a HEAD build and this build (capture mode, 1440×900) differ by less than two HEAD runs differ from each other (mean 0.09/255 vs 0.94/255; the only visible difference is the "Drag to turn" hint fade). Lighting values, colours and the environment are untouched. A CPU-rasterised paint (`willReadFrequently`) was tried and rejected because its anti-aliasing differs slightly (mean 0.4–2.6/255).
- Measured in a production build, headless Chromium with the GPU (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`), 1440×900, no scrolling, worst frame / longest main-thread task more than 5 s after load: before, 1667–1800 ms / 1754 ms (3 runs). After: 0–83 ms / 40–89 ms (11 runs). Scrolled to the range at 1.5 s: before, 370–780 ms first-frame tasks; after, nothing over 61 ms after 5 s. Jumping to the range at 11 s: no long tasks. The frame gap of 150–300 ms matches a control with the studio blocked (117–233 ms), which is the page's own tile raster after a 5000 px jump. Trade-off: the studio is ready at ~10–11 s after load instead of ~7.5 s, because batched painting takes longer, but off the main thread.
- Not done: real-device check with a warm shader cache; Safari/Firefox; the build-story 3D fallback (`build-scene.ts`) gets the PMREM fix through `createStudio` but not the shadow pre-link or offscreen first draw.

**Revision 6 — 19 October 2026 (dark only, one continuous page):** supersedes every earlier note about the light theme, theme switching and section feathers.
- Light theme removed: toggle, `scripts/theme.ts`, `src/pages/light*`, light CSS and logo variants, theme props on components. `astro.config.mjs` redirects `/light`, `/light/epc` and `/light/products/[id]` (301 on the Node server). `verify-seo` now checks 16 pages and that no light pages are built.
- One navy everywhere: `--bg`/`--night`/`--page-bg` = `#03173a` (sampled from the films' edges: Meet film top ≈ `#021f48`, last frame top ≈ `#00153d`). Hero shading ends in solid navy over its bottom 6% (fading out by 50%), so the hero dissolves completely before its edge; the Meet film masks its own top 9% and bottom 16% into the same navy. Checked at 1920, 1440 and 390 on the production build. Removed: section gradient feathers (hero, film), the purpose band, the footer top border and the solid header's bottom line (header background 93% navy with blur).
- Removed the gold progress line under the story copy, the gold hero scroll rail and all 01/02/03 numbering (story lines and EPC eyebrows).
- Verified on the production build: section seams at 1440/768/390 show no visible boundary, desktop header without a menu button, mobile menu opens, EPC header on scroll; `astro check`, `verify:seo`, `verify:enquiry`. The running dev server returned "Outdated Optimize Dep" 504s after files were deleted; restart it (`npm run dev`) to clear Vite's cache.

**Revision 9 — 19 October 2026 (Strength and standards section):** supersedes the page order above.
- **Page order now:** header → hero → Meet BlockForge film → **Strength and standards** (`#standards`) → range → purpose → enquiry → footer. Requested by the owner: "restore the 3D blocks dropping", one block hanging in the air per scroll, each with a property about strength and standards.
- Files: `Standards.astro`, `scripts/standards.ts` (scroll driver), `catalogue/proof-scene.ts` (scene), `content/standards.ts` (copy). The stack-and-knock source in `artifacts/archive/2026-10-19-rev3-unused/` was the starting point; its old `.drop` CSS was replaced by `.proof`.
- Behaviour: pinned, 640vh desktop / 560vh phones. Six beats, one catalogue model each (9-inch concrete, 9-inch stone-dust, 9-inch Lebanese, interlock block, hexagon paver, square paver). Each drops in from above with a small overshoot, hangs (slight bob and sway, turns with scroll, shadow on an invisible floor), then falls away as the next arrives. The first block drops in while the section scrolls into view, and the last one stays. Approved studio lighting via `createStudio` (unchanged); `studio.compile` runs before the first frame; DPR ≤ 1.5. Pavers are scaled up gently (`(2.5 / radius)^0.6`) so they read at the same framing; this is not true relative scale. Blocks out of frame do not cast shadows.
- Copy is sourced from the CAC Register guide "Requirements for Block Making Business in Nigeria" (SON certification against the NIS for concrete blocks, compressive-strength testing at accredited labs, clean OPC/sharp sand/water weighed per batch, machine vibration and compaction, 7–14 days shaded moist curing watered at least twice daily, visual and dimensional checks). **These lines state Norstar's process and conformance and are DRAFT: the owner must confirm each before launch** (in particular "made to the NIS", lab testing, and the curing regime). No test figures (N/mm²) are shown; add them only from real results. The earlier rule "no strength/compliance claims" is relaxed for this section only, at the owner's request.
- Fallbacks: reduced motion and no-JS show the six beats as a list with each product's still (`public/catalogue/<id>.webp`); while the scene loads, the active product's still stands in its place.
- Verified: `astro check` 0 errors, production build, `verify:seo`; Playwright (real GPU via ANGLE) at 1440×900, 768×1024 and 390×844 across beats and transitions, plus reduced motion at 390. Not checked: real phones, Safari/Firefox, or frame timing against the range-studio warm-up. FigCraft not synced (server failed to connect).

- *Revision 9a (owner, 19 Oct):* the visible "Strength and standards" heading and the product name under each beat were removed; only each beat's title and text remain (the section keeps `aria-label="Strength and standards"`, stills keep their alt text). "Cured, not rushed." became "Matured, not rushed."

**Range fixes — 19 October 2026:**
- *Scroll jump:* every range link (category, type, size) scrolled the page back to the section top (338 px desktop, 732 px phones). Their no-JS hrefs end in `#product-range`, and Lenis's `anchors` click handler on window scrolled to it despite `preventDefault`. `range.ts` now also calls `stopPropagation()`. Measured after: 0 px at 390, 900, 1280 and 1440.
- *Stage over text:* `.studio-stage` had `min-height: 540px` with `aspect-ratio: 5/4`, forcing ≥675 px width, so it covered the info column at 1181–1400 px (up to ~200 px at 1200) and ~761–1000 px. It now fills its column at `height: clamp(440px, 38vw, 560px)` (phones unchanged: square, ≤72svh). The camera already adapts to the aspect ratio. At 1440 the stage is 636×547 (was 675×540).

**Footer and reviews — 19 October 2026:**
- *Footer* (`PurposeFooter.astro`, details in `src/content/contact.ts`): four columns — brand with social icons, Explore, Visit (address, opens Google Maps), Talk to us (phone and email in Manrope at a larger size); 2×2 at ≤1000 px; on phones brand and Talk to us span both columns with Explore and Visit side by side. Address and phone supplied by the owner: Afolabi Bolaji Drive, Lekki Scheme II, Ajah, Lekki, Lagos State; +234 903 701 1471. Instagram links to `@norstar.ng`. **LinkedIn and TikTok have empty hrefs on purpose** (owner will supply them); they render as dimmed, non-link icons labelled "coming soon". Fill `href` and `handle` in `contact.ts` to activate them.
- *Enquiry / review tabs* (`Enquiry.astro`, `scripts/enquiry-tabs.ts`): ARIA tabs "Start an enquiry" / "Leave a review" (arrow keys, Home/End). Links to `#enquiry` open the enquiry tab, links to `#tab-review` (footer "Leave a review") open the review tab, and the range's "Enquire about this product" forces the enquiry tab. Without JS the tabs are hidden and only the enquiry form shows.
- *Review form is not functional* at the owner's request: name, optional photo (local preview only) and message. Submitting validates and shows "Reviews are not open on the website yet, so nothing was sent…"; nothing is uploaded or stored. Wiring it up needs an endpoint, storage for photos and a moderation decision.
- Verified: `astro check` 0 errors, `verify:enquiry` (mock), Playwright captures of footer and review tab at 390, 768 and 1440 (no horizontal page scroll), tab switching and review notice in the browser pane.
- *FigCraft synced (19 Oct 2026):* page 05 `Section / Footer` (all four variants) rebuilt to the four-column footer with social icons, and `Section / Enquiry` has the underline tabs plus a new `Tab` property whose `Tab=Review` variants (Dark Desktop/Mobile only) show the review form; homepage and EPC frames lengthened to fit. Light variants carry the same content in the old light palette. Not synced: the enquiry card still shows the old panel and "06 / ENQUIRY" label.

**Hero loop — 19 October 2026:** supersedes "plays once, holds the last frame" and the end push-in (Revision 3).
- At the owner's request the hero film now plays forward, then in reverse, and repeats while the hero is on screen. The reverse is baked into the file, because Chrome cannot play video backwards and seeking backwards in JS stutters: `public/media/hero/loop-1820.mp4` (CRF 21, 7.9 MB) and `loop-1100.mp4` (CRF 22, 2.9 MB), 240 frames / 10 s, frames 0→120 then 119→1, so the loop point is seamless. Built from the previous encodes (the source `hf_20261018_102422_….mp4` is no longer in Downloads); those are archived in `artifacts/archive/hero-v2-once/`. ffmpeg: `[0]split[a][b];[b]reverse,trim=start_frame=1:end_frame=120,setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0,setpts=N/24/TB`, x264 preset slow, `-g 48 -movflags +faststart`.
- `hero.ts`: native `loop`; an IntersectionObserver and `visibilitychange` pause it off screen and resume from the same frame. The `is-settling`/`is-held` push-in CSS was removed. Reduced motion and Save-Data still show the poster only.
- Verified (headless Chromium, real GPU, dev server): it loops, pauses when scrolled away, resumes, and drops 1 of 271 frames at 1440 and 390. The camera reverses direction instantly at each end (no easing), which is inherent to a ping-pong loop. Not checked on real phones or Safari.

**Find us map — 19 October 2026:** supersedes the page order above.
- **Page order now:** … → purpose → enquiry → **Find us** (`#find-us`) → footer. Requested by the owner: a 3D three.js map after the form, with a pin in Nigeria at 6.4462961, 3.573056 (Lekki, matching the footer address); clicking the pin zooms in further on those coordinates.
- Files: `FindUs.astro` (section + SVG fallback), `scripts/find-us.ts` (lazy loader, HTML labels and pin button), `scripts/map/map-scene.ts` (scene), `scripts/map/project.ts` (shared projection), pin coordinates in `content/contact.ts` (`location`). Borders: `content/map-shapes.json`, built by `node scripts/prepare-map.mjs` from Natural Earth 1:10m countries (dev packages `world-atlas` 2.0.2 + `topojson-client`, public domain; Nigeria simplified at 0.006°, neighbours 0.03°; 19 countries, ≈60 KB).
- Scene: Nigeria raised (0.34 units) with a fine dot texture and a gold border (`Line2`), neighbours low with faint borders, a faint 1° graticule on the sea, gold pin with pulsing rings. Camera flies down from high above when the section first comes into view; the pin (an HTML `<button>` tracked to the 3D head, so keyboard and screen readers reach it) flies the camera in over the Lagos coast, fades in a gold latitude/longitude crosshair and shows a card (address, coordinates, "Get directions" to Google Maps, "Back to map"; Esc also returns). Gentle mouse parallax on desktop. Edges dissolve into the page navy via CSS masks; tone mapping off; DPR ≤ 1.5; renders only while on screen and the tab is visible; the scene loads in idle time when the reader is within ~80% of a screen. The zoomed view stops at about 140 km across: Natural Earth has no streets or lagoons, so closer would show nothing more.
- Fallbacks: reduced motion, no-JS and WebGL failure show the same borders as an SVG with the pin, Abuja and the "Open in Google Maps" link.
- Copy ("Find us" / "Visit us in Lekki." / "Click or tap the pin to zoom in.") is draft for the owner.
- Verified: `astro check` 0 errors, production build; Playwright (real GPU via ANGLE, dev server) at 1440×900, 768×1024, 390×844: overview, pin click → zoom and card, Back → overview; no-JS at 1440 and reduced motion at 390 show the SVG. Not checked: real phones, Safari/Firefox. FigCraft not synced.

**Stale/pending:** `verify:browser`, `verify:forge`, `verify:page` and `verify:assets` target the previous GLB/video implementation and need rewriting. FigCraft native sync was **not** done (the FigCraft MCP server failed to connect this session); the `.figcraft` file still shows the previous design. Light theme background moved from #F7F5F0 to cool concrete #F4F4F1. Owner review needed: chapter copy, press-band line, colour preset names, and whether to keep the colour-preview note.


This is the starting document for another LLM or developer continuing the project. It consolidates the user's decisions and the current code/design state as of **18 October 2026**. New user instructions supersede this document. The root `AGENTS.md` points here; older `.fig` imports, screenshots, prototype notes and progress entries are historical references.

## 1. What exists and where to work

Workspace: `C:/Users/bbamz/Desktop/norstar/website-3`.

- A working Astro website with light/dark routes, real Three.js product models, native product links and an enquiry endpoint.
- The editable native design: `Norstar — Website Design.figcraft` in the workspace root. It contains four homepage layouts, reusable components, product states and an off-page handoff frame. Native Forge film sync is pending; current native Forge visuals still show the previous static placeholder.
- The supplied `blockforge-preview.html` was an interaction reference, not the brand or geometry source. Do not copy its placeholder logo, sketch/review UI, draft badges or placeholder products.
- The two sibling projects (`website`, `website-2`) are separate Next applications. No existing Astro source was found here at the start, so this Astro project was created in this directory. Continue it rather than starting another stack.

Tested tooling: Node 26.3, npm 11.6, Astro 7.4.0, `@astrojs/node` 11.1.8, Three.js 0.186.1. Use `package-lock.json` for the actual dependency versions. Interactivity is Astro markup plus TypeScript; React is not required. GSAP remains a dependency of the archived Forge experiment and is not imported by the current Forge component.

## 2. User decisions that must survive a rebuild

1. One responsive design in two themes, not competing website concepts.
2. Retain the authentic Norstar logo, factory-photo hero, typography and navy/gold identity.
3. Hero image is the newest supplied WebP. Use the exact asset, without generation or another compression pass.
4. Dark hero gradients extend farther across desktop and down mobile. Preserve the light treatment.
5. Meet has **all ten** products in **one revolving ring**. No arrows, single featured-product carousel, per-product names or specifications here. Detailed product discussion belongs later.
6. Keep the ring compact; pavers and interlocks must be present. Preserve physical product proportions/relative scale. The orbit line is visibly gold.
7. The user-approved Forge scroll film is implemented; the particle Forge remains rejected. Native sync and real-device acceptance are pending.
8. **Explore the range is approved.** Do not redesign its layout, product families, controls or geometry during unrelated work.
9. Keep the Norstar purpose section immediately before the enquiry, followed by the footer. “Building a responsible supply chain” links to the separate EPC page.
10. Do not invent strength, weight, compliance or performance claims.

## 3. Page order and content

| Order | Anchor | Current content / behaviour |
| --- | --- | --- |
| 1 | Hero | Factory WebP, company logo, navigation, “Building the future. Shaping tomorrow.” and enquiry/explore links |
| 2 | `#meet-blockforge` | Introduction on the left, decorative ten-product 3D ring on the right; text first and ring below on mobile |
| 3 | `#forge` | “The Forge.” introduction and scroll-scrubbed film; static reading layout for reduced motion/no-JS |
| 4 | `#product-range` | Approved family/size selector, real product viewer, dimensions and enquiry CTA |
| 5 | `#norstar` | Responsible-supply-chain introduction, linking to `/epc/` or `/light/epc/` |
| 6 | `#enquiry` | Labelled form and direct email link, followed by the footer |

Meet copy is fixed in `MeetBlockForge.astro`:

- Label: `02 / MEET BLOCKFORGE`
- Heading: `Meet Norstar BlockForge.`
- Body: `Norstar BlockForge brings concrete blocks and paving products to construction projects.`
- Support: `Explore our block and paving range, and speak with us about your project requirements.`
- Link: `Explore Norstar BlockForge`, targeting the product range.

Forge uses four editorial chapters and native links to the range. Draft process claims and strength pills are hidden pending owner approval; footage does not show moulding.

## 4. Hero: latest source and sharpness

**Current website source:** `public/images/factory-photo.webp`.

- User-supplied dimensions: **1672 × 941**.
- SHA-256: `ff24e0323f819da536c8b336b177e8168144af623a3eda1c4175266a0b53828c`.
- Original attachment was `codex-clipboard-2c39fd70-c003-46ef-946f-94dfabf4c7c3.webp`; the durable copy is in `public/images/`.
- This replaces `factory-photo-clear.png`, which replaced the original extracted `factory-photo.png`. Those PNGs are historical, not current alternatives.
- `Hero.astro` uses a normal `<img>` directly. There is no Astro image-service resampling, blur placeholder, AI regeneration, CSS blur or image sharpening. Keep the native asset bytes unchanged. A format change does not create additional resolution; if greater detail is needed beyond this source, request a higher-resolution original.
- The image is decorative, with empty alt text; the logo has meaningful alt text. The photo covers the hero and is cropped rather than distorted. Existing mobile crop deliberately keeps the block-production area in view.

Desktop dark horizontal navy overlay, colour `#041E3B`:

| Position | Alpha |
| --- | --- |
| 0% | .99 |
| 30% | .98 |
| 48% | .94 |
| 62% | .78 |
| 78% | .46 |
| 100% | .22 |

Desktop dark vertical fade: alpha .5 at top, 0 at 20% and 48%, .55 at 78%, 1 at bottom. Mobile dark vertical overlay: 0%/1, 32%/.99, 53%/.94, 75%/.5, 90%/.15, 100%/1. The exact CSS is in `global.css`. Native FigCraft uses equivalent gradient stops with byte-alpha rounding; its obsolete extra solid navy wash is hidden to avoid doubling the overlay. Light overlay rules are unchanged.

## 5. Design foundations and responsive layout

Fonts are local, licensed TTFs in `public/fonts/`, with OFL licences alongside them:

- Manrope 600 for headings.
- Inter 400 for body/control text; browser synthesis supplies occasional stronger weight.
- IBM Plex Mono 400 for section labels.

| Token | Dark | Light |
| --- | --- | --- |
| Background | `#041E3B` | `#F7F5F0` |
| Foreground | `#FFFFFF` | `#041E3B` |
| Muted | `#B3C2D2` | `#536273` |
| Text gold | `#F4CD75` | `#986116` |
| Action fill | `#E3952A` | `#E3952A` |
| Panel | `#0B2B49` | `#ECE8DF` |
| Border | `#38506A` | `#CFC9BC` |

The Meet orbit itself is explicitly **`#F4CD75`, 80% opacity**, in both themes. Its Three.js material has `toneMapped: false` so scene tone mapping does not mute the gold. The secondary depth guide in FigCraft is hidden; there is one visible main orbit.

Desktop design width is 1440 with a 1280 px content area and 80 px side margins. Mobile reference is 390 with 24 px margins / 342 px content. The website uses a fluid max-width container and changes to stacked layouts at 1000 px. Meet is a two-column grid above that breakpoint, with desktop 48/54 px heading, approximately 480 px copy + 120 px gap + 680×520 px ring area. On mobile the heading is 44/50 px and the reserved ring area is 300 px high. Hero heights are 900 px desktop / 1040 px mobile. The Forge film uses a 16:9 visual with responsive sticky staging; reduced motion/no-JS keep the stacked reading layout.

These are implementation facts; consult the existing CSS/components before recreating styles. FigCraft PNG product compositions are static layout references, while real GLB camera framing and physical scale are implemented in code. Extra keyboard controls in the website are intentional accessible equivalents of drag.

## 6. Meet ring: implemented real 3D

Files: `src/scripts/meet.ts`, `ring-scene.ts`, `models.ts`, `src/data/products.ts`.

- Ten GLBs are loaded, centred without normalising their size, and arranged around a parent group at radius **0.95 m**.
- Only the parent group's Y axis changes, at **2π / 20 radians per active second**. No AnimationMixer or individual turntable clip is used.
- An orthographic camera remains fixed at `(0, 1.65, 2.7)` looking at the ring centre. The introduction, navigation and camera never revolve.
- The gold guide is a 128-point Three.js LineLoop at Y = −0.1 m, same radius as the ring. Gold colour/opacity are specified above.
- Renderer and GLBs import lazily near the viewport. IntersectionObserver and `visibilitychange` stop offscreen/hidden animation and reset timing on resume. DPR is capped at 1.5.
- The canvas is decorative, `aria-hidden`, within an inert container and outside keyboard navigation.
- Layout space is reserved. A complete-ring PNG is visible during loading, for reduced motion, unavailable WebGL, model failure, context loss and no JavaScript.
- The current fallback is **`public/images/complete-ring-gold.png`**, captured from the actual GLB renderer after the gold-line update. Re-capture it whenever camera/geometry/orbit appearance changes. Never create it by flipping or spinning flat product PNGs.
- At initial reduced motion, the renderer and GLBs are not requested. Toggling the preference stops the ring and restores its static image.

## 7. The Forge: scroll-scrubbed film (implemented 18 October 2026)

`Forge.astro` now implements the user-approved Phase 3 scroll film. It loads a prepared 10.875 s H.264 video (desktop 1280×720, mobile 854×480, GOP 2, no B-frames, faststart) and seeks it via scroll progress through four editorial chapters (Materials 0–1 s, Mix 1–3 s, Mould 3–4.5 s text-only, Finished 4.5–10.875 s). The video loads lazily near the viewport; muted playsinline, no autoplay. Scroll seeking uses a passive listener with rAF 0.15 interpolation; chapter weights map progress to time. Desktop wraps 400 svh with sticky 100 svh stage; mobile 350 svh with centered stage. Reduced motion and no-JS show the final poster (`forge-last.webp`) and stacked chapter text; blocked/slow connections show the first poster (`forge-first.webp`) with no crossfade to last. Process claims (`strength.headline`, `strength.perFamily`, `strength.footnote`) and strength pills remain hidden pending owner approval (`processClaimsConfirmed = false`). The earlier particle Forge (`forge.ts`, `forge-runtime.ts`) and its FigCraft storyboard page are archived and rejected; they are not a brief to restore. Native FigCraft sync for this revision is blocked (no edits were made); browser test suite passed (Chromium 320/390/768/1440 both themes, forward/back seek, anchors, reduced/no-JS/blocked video). `npm run verify:forge` runs the dedicated browser check. Wider full-page suite passed all six viewport/theme combinations against development preview (`PREVIEW_URL=http://localhost:4321`), including product controls, mocked form, reduced motion, native links and API rejection; `verify:assets` and `verify:enquiry` passed. No production-preview full-page test, real-device, Safari or Firefox test. No real email sent. Media preparation: `node scripts/prepare-forge.mjs <source.mp4> <ffmpeg.exe> [last-motion-frame]` produces the two videos, two posters, `media.json` with chapter weights and trim metadata, and `inspection.json` with frame deltas. The retained source is `artifacts/forge-film/source/forge-original.mp4`.

## 8. Product assets and geometry — all exports complete

Source pack was `C:/Users/bbamz/Downloads/norstar-3d-product-models.zip`. The extracted copy used for export is `.codex-qa/product-assets/norstar-3d-products/`; `models/` contains Blender masters, `previews/` original PNGs, `validation.json` and `START-HERE.md` the source dimensions. `.codex-qa` is ignored, so a fresh checkout may need the source pack extracted again. The browser-ready GLBs and original PNGs are durable under `public/`.

| Product ID | L × W × H, mm | Required geometry |
| --- | --- | --- |
| hollow-6inch | 450 × 150 × 225 | Two rounded rectangular through-cores, closed long side faces |
| hollow-9inch | 450 × 225 × 225 | Two cores, wider block |
| lebanese-6inch | 400 × 150 × 200 | Nine staggered openings, including smaller end openings |
| lebanese-9inch | 400 × 225 × 200 | Thirteen openings in 4 / 5 / 4 pattern |
| stone-dust-6inch | 450 × 150 × 225 | Two cores, darker concrete |
| stone-dust-9inch | 450 × 225 × 225 | Two cores, darker concrete |
| interlock-60mm | 200 × 100 × 60 | Grooved rectangular solid, top channel; not invented zigzag paving |
| interlock-80mm | 200 × 100 × 80 | Thicker version of the same supplied form |
| paver-60mm | 200 × 200 × 60 | One square slab with shallow cross joint |
| paver-80mm | 200 × 200 × 80 | Thicker square slab |

Blender 5.2.2 automation baked 1024×1024 colour and tangent-normal maps, applied existing modifiers, triangulated and exported one selected product mesh per GLB. Studio floors, cameras, lights and animation tracks were excluded. Both maps are embedded; roughness is preserved. Masters and PNGs were not edited. GLB uses metres and +Y up: browser X=length, Y=height, Z=width. Manifold topology, expected opening counts, dimensions and maps are verified. Export details are in `public/models/export-manifest.json` and `docs/ASSETS.md`; script: `scripts/export_products.py`.

The source models are website visualisations, not measured mould tooling. Opening/shell/web sizes, grooves, unseen end details, surface appearance and paving mould dimensions require final review. Preserve these source approximations rather than silently redesigning them. Do not infer structural performance from a render.

## 9. Approved product range: implemented interactions

`ProductRange.astro`, `range.ts`, `range-scene.ts`, `stage.ts`, `particles.ts` and `models.ts` implement the range. Five families each have two sizes. Native anchors point to `/products/[id]/` and `/light/products/[id]/` with `#product-range`, so all twenty variant/theme pages work without JavaScript.

JavaScript enhances selection in place: it updates family/size state, URL, heading, dimensions, geometry description, supplied PNG and accessible announcement. The viewer uses actual baked meshes and consistent physical scale/camera. Product changes fade the preceding mesh into sampled surface points, morph gently to the next real surface, then reveal its material over 1.3 active seconds. `particles.ts` remains active for this approved range effect; do not delete it while archiving Forge.

Drag rotates the viewer parent; buttons rotate left/right by 22.5° or reset it. Buttons provide the keyboard equivalent. Touch uses `pan-y` plus a horizontal drag threshold. Selection races are guarded, and pointer listeners are cleaned up when the viewer is recreated after a motion-preference change. No automatic individual product turntable runs. Reduced motion uses exact supplied PNGs and retains selectors/facts. The enquiry CTA preselects the family and seeds product details without erasing existing user text.

## 10. Enquiry: implemented form; live delivery pending

Recipient is exactly **info@norstang.com** (user supplied; do not silently change its spelling).

Fields: required name, email-or-phone contact and delivery area; optional company, product checkboxes, quantity and project details. Visible labels, required validation, contact-format checks, server validation, field errors, sending state and failure preservation are implemented. Native POST works without JavaScript. The form includes a honeypot and bounded input lengths; the Node endpoint rejects cross-origin requests and has a small per-process rate limit.

Files: `Enquiry.astro`, `scripts/enquiry.ts`, `lib/enquiry-schema.ts`, `lib/enquiry-delivery.ts`, `pages/api/enquiry.ts`.

Delivery uses an isolated Resend HTTP transport. Server-only `RESEND_API_KEY` and `ENQUIRY_FROM` (a verified sender) remain unconfigured. `.env.example` lists them. Runtime environment variables are supported; Astro development also reads `.env`. Without configuration the server returns HTTP 503 and explicitly says the enquiry has not been sent. Success requires an accepted provider response containing a receipt ID. No real email was sent during development verification. Tests mock valid sends; do not send test messages to the real inbox.

The current Node adapter is required for `/api/enquiry`; the rest of the site is prerendered. The production domain is not yet configured. Add its exact hostname to `security.allowedDomains` when deployment is requested. No production deployment or provider account was created.

## 11. File map

| Path | Responsibility |
| --- | --- |
| `src/layouts/SiteLayout.astro` | Document, local fonts/CSS import, accessible skip link, theme persistence/toggle |
| `src/components/Home.astro` | Page sequence and selected-product/theme props |
| `Hero.astro` | Latest WebP, original branding and hero copy/navigation |
| `MeetBlockForge.astro` | Static copy, reserved inert ring container, static fallback |
| `Forge.astro`, `src/scripts/forge-film.ts` | Responsive film, lazy sources, scroll seeking and static fallbacks |
| `src/content/forge-chapters.ts`, `strength.config.ts` | Chapter mapping and owner-gated claims |
| `scripts/prepare-forge.mjs`, `verify-forge.mjs` | Media preparation and dedicated browser checks |
| `ProductRange.astro` | Approved selectors, product facts, fallback and accessible turning controls |
| `Enquiry.astro` | Labelled form and email link |
| `Purpose.astro`, `PurposeFooter.astro` | Supply-chain introduction before enquiry; separate shared footer |
| `EpcPage.astro`, `pages/epc.astro`, `pages/light/epc.astro` | Separate EPC journey in both themes; native stage anchors and links back to range/enquiry |
| `SectionIntro.astro` | Reusable section heading/body layout |
| `src/styles/global.css` | Tokens, fonts, shared and responsive styling; hero gradient stops |
| `src/data/products.ts` | Authoritative frontend product metadata and family definitions |
| `src/pages/index.astro`, `light.astro` | Default theme entry routes |
| `src/pages/products/[id].astro`, `light/products/[id].astro` | Prerendered variant pages |
| `public/models/` | Ten GLBs and export manifest |
| `public/products/` | Unchanged supplied PNG previews |
| `public/images/` | Latest hero WebP, original logo SVGs, current complete-ring fallback and older reference images |
| `artifacts/previews/` | Browser/native captures and generated gallery; outside the customer site |
| `artifacts/verification/` | Structured checks and design-sync evidence |

## 12. FigCraft: current file and important IDs

The installed native application exposes a local control API. At the last sync its process was `figcraft.exe --control 7979`; an earlier session used 7980. **Discover the active port before reconnecting.** The CLI is `C:/Program Files/FigCraft/figcraft-cli.exe`. Commands and tool schemas come from `commands --json` or MCP `tools/list` / `list_commands`; do not guess mutation parameters. Use the native app/CLI for `.figcraft`, not Figma cloud tools without a real Figma destination.

| Theme / viewport | Homepage | Forge section instance | Forge component | Ring component |
| --- | --- | --- | --- | --- |
| Dark desktop | 3 | 5673 | 4774 | 1675 |
| Dark mobile | 117 | 5895 | 5218 | 1702 |
| Light desktop | 254 | 6120 | 4996 | 1729 |
| Light mobile | 367 | 6342 | 5443 | 1756 |

Homepage page: 2. Product states page: 3368. Sections/form/handoff page: 4733. Existing sources/assets page: 6597. Archived rejected Forge page: 2519. Current off-page handoff frame: 6567. Approved WebP reference image: 6598; its native embedded image hash matches the website asset SHA-256.

Hero backgrounds: 4, 118, 255, 368. Main dark gradients: 6 (horizontal desktop), 7 (vertical desktop), 120 (mobile). Obsolete extra solid washes 5 and 119 are hidden. Gold ring guide masters: 2015, 2141, 2267, 2393; their instances inherit the style. Current film placeholder stage masters: 6601, 6621, 6641, 6661. IDs can change after structural edits; inspect names and hierarchy before reuse.

Edit reusable component masters when possible so homepage instances stay synchronised. Description support is component-only in the current native API; use visible text in the off-page handoff frame for broader annotations. Save a version/backup before a major change, preserve unrelated user edits, save the authoritative root file, render the affected layouts and verify the persisted document. A CLI export can create .fig experimentally, but `.figcraft` is the reliable editable source here.

The last sync updated all four hero backgrounds, dark gradients, four ring masters and inherited guides, four Forge component masters and their homepage instances. Homepages were resized to their footer bottoms after layout reflow: 5039 px desktop / 6101 px mobile. Header/logo nodes were unchanged. Product range content was preserved; only its vertical page position followed the Forge reflow. Native exports are `figcraft-homepage-*`, `figcraft-forge-*`, `figcraft-ring-*` in the preview folder. The current handoff frame replaces stale GLB-export and particle-Forge instructions.

## 13. Run, preview and verify

```powershell
npm ci
npm run dev
# http://127.0.0.1:4321/ and /light/

npm run check
npm run build
$env:HOST='127.0.0.1'
$env:PORT='4323'
npm start
# production build: http://127.0.0.1:4323/
```

Capture gallery, separate from the customer page:

```powershell
node scripts/build-preview-gallery.mjs
python -m http.server 4324 --bind 127.0.0.1 --directory artifacts/previews
```

Existing checks:

- `npm run verify:assets`: ten GLBs, dimensions, topology/openings, embedded maps/tangents, mesh-only/no animation.
- `npm run verify:browser`: Meet at 390/768/1440 px in both themes, framing and physical scale, a full revolution, camera stability, lazy loading, offscreen pause, controlled hidden-state event, reduced motion, no WebGL, failed GLB and no-JavaScript fallback. Set `PREVIEW_URL` to use the production port.
- `npm run verify:forge`: dedicated film checks; set `PREVIEW_URL` for a non-default server (default localhost:4321). Evidence: `artifacts/forge-film/browser/results.json`.
- `npm run verify:page`: wider page regression; historical reports do not establish current film acceptance.
- `npm run verify:enquiry`: validation, fixed recipient, provider receipt, rejection/network/missing-configuration boundaries using a mock transport.
- `node scripts/preview-meet.mjs`: captures the real ring and refreshes the gold fallback. Rebuild or copy the generated asset into the production output before checking production fallbacks. It supports `PREVIEW_URL`.

The latest WebP/gold revision passed all six width/theme checks, exact website/native asset hashes and saved native structure checks; see `artifacts/verification/webp-gold-revision.json` and `meet.json`. The revolution measured 20.00 s using paired animation-frame timestamps, avoiding wall-clock and software-rendering sample skew. The full initial feature checks also passed at all six width/theme combinations. A browser hidden-state event was tested through a controlled override, not a physical tab switch; do not overstate that evidence. Additional lifecycle checks covered reduced-motion changes, context loss and pointer cleanup. The build reports a large lazy Three.js chunk advisory; the hero does not eagerly load that engine, and reduced motion avoids the ring renderer/assets.

On future visual changes, run appropriate type/build checks and inspect real browser/native exports at the relevant widths/themes. Do not repeatedly retest unchanged low-impact code without a reason. Never claim a screenshot or storyboard proves live WebGL motion. Refresh the preview gallery after captures so it does not show rejected states as current.

## SEO/share metadata — implemented 18 October 2026 (current)

`SITE_URL` is an optional build-process environment value, validated in `astro.config.mjs` as an HTTPS origin without credentials/path/query/fragment. It is deliberately not loaded from `.env` by that config. When present, `SiteLayout.astro` emits absolute canonical, Open Graph, Twitter and minimal Organization JSON-LD values using the existing Norstar name/logo and unchanged factory hero image. Theme variants canonicalise to their default-theme path; products expose existing labels/dimensions. `robots.txt` allows crawling except `/api/` and advertises `sitemap.xml`; sitemap lists home, EPC and ten canonical product routes once.

When `SITE_URL` is absent, site pages are `noindex, nofollow`, robots disallows crawling and sitemap has no URLs; origin-dependent metadata/JSON-LD is omitted. This guards against accidental indexing of local or unconfigured builds; it is not access control. Before public launch, set the real origin at build time and separately configure the real deployment hostname under `security.allowedDomains`. No production domain is currently approved.

`npm run verify:seo` checks the built output. It does **not** build itself or switch origin modes automatically — run a matching build first:
- No-origin: `npm run build && npm run verify:seo`
- Configured: `SITE_URL=https://example.test npm run build && SITE_URL=https://example.test npm run verify:seo -- https://example.test`
Rebuild without SITE_URL after testing. Build warning for the existing >500 kB Three.js chunk remains.

## 14. Remaining work and non-goals


- Phase 3 film is implemented, not fully accepted: native FigCraft sync is blocked (no edits); real devices, Safari and Firefox remain untested. Owner approval is needed for process claims/pills.
- Phase 5 live email remains blocked by credentials; no real mail sent. Configure provider key and verified sender, then test only with explicit authorisation. Phase 7 launch/deployment remains incomplete.
- Final product review of source approximation details and paving mould sizes.
- EPC destination is implemented at `/epc/` and `/light/epc/`. Production hosting/domain remain to be confirmed.
- Anatomy and wall-building demonstrations remain optional later ideas, not part of the current page.
- Do not import the reference HTML's draft tools or restore the rejected particle Forge. Do not rebuild the approved range, invent products, change the corporate logo or regenerate supplied assets during unrelated changes.

Keep this document, `MOTION_SYSTEM.md`, `ASSETS.md`, `PROGRESS.md`, the native off-page handoff and the actual implementation aligned as the user's decisions evolve.

## 15. Latest design revision — EPC destination

The user moved “Building a responsible supply chain” ahead of the contact form and requested a separate EPC page. The pasted HTML is reference only. The new page uses Norstar typography and themes, explains Engineering / Procurement / Construction and their handoffs, and connects back to the approved BlockForge range and enquiry. It uses native stage links and static content, without autoplay or a scrub animation. No draft/review UI from the reference is included. The original hero and product experience are unchanged.

Native page `07 / EPC — connected project journey` contains desktop/mobile layouts in both themes; current frame IDs and sync evidence are in `artifacts/verification/epc-design-sync.json`. Four homepage layouts have the new order and CTA. Browser testing at 390/768/1440 is explicitly deferred at the user’s request for this revision; previous browser reports do not validate the EPC page or revised section order. Source/type and production build checks are the current verification scope. Native renders are in the preview gallery.

## Light-theme correction — 17 October 2026

The supply-chain section and shared footer now follow the selected theme. Removed fixed navy surfaces, white text and dark-theme supporting colours from these sections in favour of the existing background/panel/foreground/muted/gold/border tokens. The footer uses both supplied logo variants, switched with the existing theme selectors. Light uses warm ivory surfaces, navy text and muted slate; dark retains its original appearance. Updated both light native component masters and their inherited homepage/EPC layouts; preserved current live document edits. Refreshed native previews. Browser testing remains deferred at the user’s request.

## Hollow-block material/shape sample — 17 October 2026

User requested a single hollow-block Blender review before extending changes to the other products. The isolated 6-inch study is in `artifacts/model-review/hollow-6inch-v1/`; reproducible scripts are `scripts/prepare_hollow_textures.py` and `scripts/review_hollow_sample.py`. Source-mesh audit found equal 450 × 150 mm outer top/bottom extents and 225 mm height; no outer taper was found. Preserve the supplied core/groove geometry. Sample reduces the edge bevel from 1.2 to 0.6 mm and uses separate top/side material patches extracted from the newly supplied `Downloads/norstar-code-only/assets/products/hollow-block-6.png`. Broad lighting is normalised; bump and roughness are inferred, not recovered physical maps.

Historical sample stage: the user subsequently approved this surface method and requested it across the collection; see Product library V2 below. At the initial sample stage, source Blender masters, production GLBs, supplied PNGs, website source and native layouts were unchanged. Front/end/top/angled orthographic Blender renders and an editable packed `.blend` are the review deliverables. Browser testing remains deferred; no browser checks or website deployment are needed for the isolated sample. Review its shape and finish before extending or baking it into production assets.

## Product library V2 — approved surface method across ten products

The user approved the hollow-block sample and requested the same approach for the other products, documentation for future interlock designs, and replacement in the editable design. All ten products now have new packed Blender working models and transparent renders in `artifacts/product-library-v2/`. This is a family-specific image-derived material update with maximum 0.6 mm bevels; original mesh vertices, physical dimensions, holes and grooves are retained. Top/side finishes are separated. No taper was introduced or corrected where none existed. Roughness/bump remain estimates, texture repetition is possible, and stone-dust source resolution is limited.

Reusable instructions and properties: `docs/PRODUCT_CREATION.md`, `docs/product-library-v2.json`, `docs/new-interlock.template.json`. Original source copies and supplied references are durably preserved under the new library; the models contain packed maps. New interlock moulds need a confirmed outline, footprint, thicknesses and edge/groove/lug details; do not infer a generic pattern or reuse the current mould automatically. Native component/page IDs: `docs/figcraft-product-map.json`. Build/replacement scripts are in `scripts/prepare_product_library_textures.py`, `build_product_library.py`, `build_product_library_gallery.py` and `sync_product_library_figcraft.py`.

The ten native product masters are replaced with actual Blender-rendered RGBA cutouts. Changes propagate to the four light/dark desktop/mobile homepages, four ring compositions and forty product-range states. Source geometry, approved controls, user layout edits, hero/Forge/EPC content and native prototype IDs are preserved. A new internal `08 / Product library V2 — models and creation properties` page documents the collection outside customer frames. New image children are fitted to the actual existing instance sizes to avoid FigCraft’s master-size insertion behaviour. The authoritative `.figcraft` is saved; native render hashes and persisted structure are verified. Gallery: `artifacts/product-library-v2/index.html`; native evidence: `artifacts/product-library-v2/native-sync-report.json`; geometry/texture report: `artifacts/verification/product-library-v2.json`.

The approved V2 collection is now synchronised to the website as required by the project handoff. All ten production GLBs contain baked base-colour, tangent-normal and roughness maps; updated transparent range fallbacks are in `public/product-renders/`. The ring still is freshly generated by the actual GLB renderer. Previous web assets are backed up; supplied original PNGs and Blender masters remain unchanged. No deployment, enquiry submission or browser test suite was run. A hidden browser renderer was used only to produce the required ring fallback asset. The native renders remain static design references.

### Website synchronisation — 18 October 2026

All ten V2 models are installed under `public/models/`, each with three embedded 1024 px colour/normal/roughness textures. New range fallbacks: `public/product-renders/`; source PNGs in `public/products/` are preserved. The real GLB ring fallback was regenerated, then copied to the build output. Source dimensions and +Y-up bounds, topology, tangents, maps, source hashes, 40 native states/four rings and inherited image sizing are verified. Source check and production build are the verification scope; browser suites remain deferred. The only hidden-browser work generated the required ring still. Previous production assets and source snippets are backed up in `artifacts/product-library-v2/website-before-v2/` (code backups use `.bak` to stay outside type checking). The existing lazy Three.js chunk advisory remains. No deployment or real enquiry was sent.

## 9-inch Lebanese reference correction — 18 October 2026

The user flagged the 9-inch Lebanese against `lebanese-block-9.png`. The former source had generic smooth oval cuts and the common low camera angle made them read as shallow holes. This product now uses thirteen traced, tapered/rounded mouth silhouettes in the same 4 / 5 / 4 arrangement, with the small end cores and central end groove. Overall dimensions remain 400 × 225 × 200 mm; the other nine approved models are reused unchanged. The original supplied source is preserved; the corrected working geometry source is `artifacts/product-library-v2/corrected-sources/lebanese-9inch.blend`.

Reproduction: `scripts/trace_lebanese_9inch_reference.py` projectively rectifies the photographed top plane, thresholds/smooths thirteen opening regions and records convex smoothed profiles in `artifacts/model-review/lebanese-9inch-correction/traced-profiles.json`. `scripts/correct_lebanese_9inch.py` extrudes these profiles as actual bores and checks manifold topology, Euler −24 and all thirteen through-rays. Recipe: this product’s `geometry_recipe` in `docs/product-library-v2.json`. These contours follow visible image boundaries and remain visual estimates affected by the photo, not measured factory tooling. Unseen internal taper is not inferred.

The product-specific preview is higher and end-facing, matching the reference more closely. The website range uses the equivalent camera direction and a 0.76 camera zoom only for this product, restoring the existing view for other selections. Meet’s camera, shared parent rotation and all controls remain unchanged. The 9-inch top texture uses deterministic periodic patch quilting from the supplied top surface (seed 42018, 48 px patches, 24 px stride, 1024 px output), removing the obvious narrow-strip repetition; it does not generate a substitute product. Other family finishes are unchanged. Cavity occlusion is kept separate from unlit base colour and packed into the red channel of the roughness/metallic texture for glTF; there are still three embedded maps.

Updated working model, collection gallery, native product master and inherited layouts, web GLB, range fallback and actual-ring still are kept in sync. Evidence and side-by-side comparison are in `artifacts/model-review/lebanese-9inch-correction/`. Source/build, GLB and saved native structure checks cover this correction; browser test suites remain deferred, with hidden rendering used only for the required ring still.
