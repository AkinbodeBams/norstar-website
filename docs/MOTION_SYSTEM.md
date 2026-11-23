# Runtime motion and handoff

**20 October 2026 — block applications / standards relocation:** the former Standards floating-block scene now accompanies five application captions (concrete, stone-dust, Lebanese, hexagon and square). The existing driver and view derive their beat count from that dataset; track heights remain 640vh desktop / 560vh phone. The first hollow block retains the story handoff. No changes to geometry, framing, renderer, lighting, shaders, warm-up, fallbacks or performance governor. The relocated standards section follows the range and uses the existing heading/copy reveal observer and ambient mood on a transparent background. It adds no canvas, animation loop or 3D asset. Native FigCraft sync remains unavailable.

**20 October 2026 — continuous-3D copy refresh:** text only, as explicitly required by the owner. No motion, geometry, lighting, CSS, scroll timing, loading or performance changes. The longer Meet introduction was reviewed at 390/768/1440 px. See handoff section 0; native FigCraft sync remains unavailable.

**Mobile inline-video preview (CURRENT on branch mobile-inline-video, 19 October 2026):** the owner requested a separate branch and live Cloudflare site to try normal video playback in Meet BlockForge on phones. This branch deploys only to Worker norstar-mobile-preview at https://norstar-mobile-preview.galaxysailor.workers.dev in galaxysailor@icloud.com. It has its own SESSION namespace (29d3af60b10947698f63ca678e999d70). The original Worker norstar-blockforge remains on rollback version 57458bb2-23c0-4c5c-8422-6d4727890afd. Baseline source snapshot on this branch: 3fb792c.

On coarse-pointer devices or initial widths below 900 px, the section uses a 25.04 s native H.264 video, 960 x 542, 24 fps, 3,772,209 bytes, encoded from all 601 approved desktop WebP frames. There is no pinned mobile track, canvas drawing, scroll seeking, image-frame fetching or render loop for this film. It plays muted and inline when at least 25% of the video is visible, pauses offscreen/hidden, runs at 1.5x speed and loops automatically. Hover or a finger hold pauses it; leaving/releasing resumes. Space/Enter held on the focused film provides the same keyboard interaction. Pointer cancellation and lost capture release the hold without blocking native vertical scrolling. There are no Pause/Replay buttons or visible Read Story disclosure. Captions follow video time. Reduced motion and Save-Data require a tap. Blocked autoplay exposes Play; failed video keeps the poster and product link. No-JS offers the poster and direct Watch link. A Tap to play overlay appears only when reduced motion, Save-Data or autoplay policy requires explicit playback. The full frame is shown without cropping. Desktop keeps the prior scroll renderer. Mode is selected at page load; touch landscape remains in mobile mode.

The film is served at /api/meet-film with explicit HTTP single-range delivery from the fixed approved asset (full/HEAD, 206, 416, suffix/open-ended ranges and If-Range). This corrects the static asset response that returned 200 for media range probes. Range behavior has a dedicated check: npx tsx scripts/verify-video-response.ts.

Files: src/pages/api/meet-film.ts, src/lib/video-response.ts, src/env.d.ts, src/components/MobileMeetFilm.astro, src/scripts/mobile-meet-video.ts, src/styles/mobile-meet.css, public/media/meet/mobile-inline.mp4. Existing BuildStory imports the mobile initializer before the original renderer, which skips the mobile section. Other page sections, product geometry, lighting and email behavior are unchanged. npm run deploy on this branch targets the preview; no production promotion is authorized by this experiment. Keep noindex until a domain is approved.

Verification: npm run check, npm run build, node scripts/verify-mobile-inline.mjs (390/768 touch, 1440 desktop; real media playback progression, zero mobile sequence requests, hold/release/cancel, hover, keyboard hold, looping/re-entry, reduced motion, Save-Data, blocked autoplay/video, no-JS). Reports/captures: artifacts/verification/mobile-inline/. These are Chromium browser checks, not physical iPhone/Pixel or native Safari acceptance. Native FigCraft sync is pending: no connected document session or running FigCraft control process was available. Existing cinematic sync debt also remains. Preview gallery: artifacts/previews/mobile-inline-video.html.

## Mobile Meet film rollback - 19 October 2026 (current)

**Mobile performance rollback - 19 October 2026 (CURRENT):** the owner reported that the mobile worker update made the animation worse on phones. Cloudflare has been restored to the previous Downloads-project version 57458bb2-23c0-4c5c-8422-6d4727890afd at 100% traffic. The rejected version was 9cb2e386-7117-45f6-a4a7-0778b92357c4. The source uses the prior shared canvas film renderer again, including its original frame buffering and adjacent-section loading. The original mobile lag remains unresolved.

The rejected worker moved decoding/drawing off the main thread, reduced the full-frame buffer to twelve images with two concurrent loads, and capped progress messages at 30 Hz. Its synthetic page-frame and memory measurements did not establish visual film tracking or physical-phone smoothness. Do not treat those measurements or endpoint smoke checks as acceptance. Source and test scripts from the rejected change are archived in artifacts/archive/2026-10-19-rejected-mobile-worker/; existing mobile-film*.json reports and the performance gallery are historical evidence only. Verify actual displayed-frame progression under touch scrolling and network load before proposing another mobile change. Runtime rollback does not change the approved design; existing native cinematic sync remains pending.

Hosting update (19 October 2026): deployment source is `C:/Users/bbamz/Downloads/website-3`, using Astro Cloudflare at https://norstar-blockforge.galaxysailor.workers.dev in `galaxysailor@icloud.com`. No cinematic motion, geometry, lighting or layout was changed for hosting. Native design/gallery need no hosting-specific update. See handoff section 0 and PROGRESS for current verification.

## Implemented: Meet BlockForge

`src/scripts/meet.ts` lazily imports the Three.js ring renderer as the section approaches the viewport. `ring-scene.ts` loads ten baked GLBs, centres each mesh without resizing it, and puts them on a 0.95 m radius ring. Only the ring group's Y rotation changes, at 2π / 20 radians per second. The camera, text and navigation remain fixed. GLBs have no animation tracks and no AnimationMixer is used.

IntersectionObserver gates rendering and animation. `visibilitychange` stops animation while the document is hidden. Resuming resets the clock, so elapsed background time does not cause a jump. Rendering has a capped device pixel ratio of 1.5. The canvas is decorative, inert and outside keyboard navigation.

The shared guide is gold `#F4CD75`, opacity 0.8, with `toneMapped: false`, in both themes. The static `public/images/complete-ring-gold.png` is rendered from the real scene with that same guide. Reproduce it with `PREVIEW_URL` pointing at a running production server and `node scripts/preview-meet.mjs`. It is visible while loading, when WebGL cannot initialise, when models fail to load, when the WebGL context is lost, with no JavaScript, and when reduced motion is requested. Reduced motion at page load does not request the renderer or GLBs. Changing that preference after loading stops rotation and shows the PNG.

## Current: The Forge scroll-scrubbed film (implemented 18 October 2026)

`Forge.astro` implements the user-approved Phase 3 film, independently of hero and Meet ring. Prepared 10.875 s H.264 assets: desktop 1280×720 (7,544,206 bytes), mobile 854×480 (2,960,158 bytes), GOP 2, no B-frames, faststart. The video loads lazily near viewport, muted/playsinline, without autoplay. A passive scroll listener and rAF interpolation seek by four weighted chapter intervals: Materials 0–1 s, Mix 1–3 s, Mould 3–4.5 s (text-only), Finished 4.5–10.875 s. Desktop stage is sticky inside a 400svh wrapper; mobile uses 350svh. Reduced motion and no-JS retain a final poster and all stacked chapters. Blocked/slow video uses the first poster initially and hard-swaps to the final poster at the final chapter; no crossfade. Process claims and strength pills stay hidden pending owner approval (`processClaimsConfirmed = false`).

`forge.ts` and `forge-runtime.ts` retain the rejected particle prototype as inactive reference code; do not restore it. `particles.ts` remains in use by approved product-range transitions. Native FigCraft sync is blocked; no native edits were made for this revision. Dedicated browser suite passed Chromium 320/390/768/1440 in both themes, forward/back seeking, anchors, reduced/no-JS/blocked video. Real-device, Safari and Firefox testing remain untested. Full-page suite passed all six viewport/theme combinations against development preview (`PREVIEW_URL=http://localhost:4321`); production-preview full-page verification remains untested. Asset and enquiry suites passed; no real email sent. `npm run verify:forge` runs the dedicated suite. Media preparation command: `node scripts/prepare-forge.mjs <source.mp4> <ffmpeg.exe> [last-motion-frame]`.

## Implemented: Product selection

`range.ts` keeps the five families, ten sizes, title, dimensional facts, supplied PNG fallback and accessible selection announcement in sync. Each selector is a native anchor to a prerendered product page. JavaScript enhances selection in place and updates the URL. Native page navigation remains functional without JavaScript, in both themes.

`range-scene.ts` uses the same camera and physical metre scale for all products. A change gently fades the preceding solid mesh into its sampled surface points, morphs those points with a restrained stagger/scatter to the next real mesh, then reveals the new baked material. The transition takes 1.3 active seconds and pauses offscreen or while hidden. There is no automatic product turntable. Pointer drag rotates the viewer's parent group; left/right buttons rotate by 22.5°, and Reset restores the view. Buttons provide the keyboard equivalent. Vertical touch scrolling remains available through `touch-action: pan-y` and a horizontal-drag threshold.

Reduced motion disposes the 3D viewer and stops the particle transitions. Family/size controls, dimensions and the exact supplied product PNG remain usable. Errors and context loss retain that PNG and hide unavailable rotation controls.

## Implemented: Enquiry handling; live delivery pending configuration

The form uses labelled fields, native required validation, a shared contact validator, accessible field errors, sending state and a server endpoint. Failed submissions keep the visitor's details. The user-confirmed recipient is info@norstarbf.com. The server requires a Resend key and verified sender; it returns a clear 503 when unconfigured and never simulates successful delivery. Mock transport checks cover provider acceptance, missing receipts, rejection and network failure. No real emails were sent during verification.

## Delivery notes

- Blender masters already contain rotation keyframes, intentionally not exported for the shared ring.
- GLB export with baked textures is now complete; the earlier design's “exports pending” note is superseded by `public/models/export-manifest.json`.
- Enquiry success must only appear after the configured delivery endpoint accepts a request. The reference HTML sends nothing.
- Implementation notes stay outside the customer-facing page.
- Opening sizes, grooves and surface textures require final review against physical products.
- FigCraft's rejected four-phase Forge storyboards are archived. Its four homepage layouts still use the earlier static film placeholder; native film sync is blocked. The browser behaviours described above are actual runtime implementations, not native FigCraft animations. Anatomy and wall-building ideas remain out of scope.

See [the consolidated handoff](IMPLEMENTATION_HANDOFF.md) for the current design decisions, native node map, geometry dimensions, source asset provenance and implementation checklist.

## Current: EPC destination and section order

Supply chain now precedes enquiry. Its CTA opens `/epc/` or `/light/epc/`. EPC is a static editorial journey with native stage anchors, shared theme controls and links back to products/contact. No autoplay, scrub animation or new render loop is added. Content remains accessible without JavaScript; shared reduced-motion styles disable smooth scrolling. The reference HTML supplies the handoff concept only. Browser verification is deferred at the user’s request for this revision.

## Light-theme correction — 17 October 2026

The supply-chain section and shared footer now follow the selected theme. Removed fixed navy surfaces, white text and dark-theme supporting colours from these sections in favour of the existing background/panel/foreground/muted/gold/border tokens. The footer uses both supplied logo variants, switched with the existing theme selectors. Light uses warm ivory surfaces, navy text and muted slate; dark retains its original appearance. Updated both light native component masters and their inherited homepage/EPC layouts; preserved current live document edits. Refreshed native previews. Browser testing remains deferred at the user’s request.

## Review-only hollow-block study

The separate `artifacts/model-review/hollow-6inch-v1/` Blender sample does not change the production ring, range, GLBs, fallbacks or motion. It provides static orthographic shape/material review. Any later approved asset replacement must retain physical scale, product controls and existing runtime behaviour, and refresh relevant fallbacks.

## Product library V2 — native render replacement

The approved sample method now covers all ten Blender working models and the native design’s transparent product renders. Runtime rotation, transitions and lazy loading are unchanged. Model materials and their range/ring fallback assets are now V2. The static native collection is documented in `PRODUCT_CREATION.md`; do not treat it as a live 3D spin or replace meshes with PNG planes. Native Forge layouts still show the earlier placeholder because the film sync is blocked. On later website integration, preserve shared-ring Y rotation, actual physical scale and existing lifecycle/accessibility behaviour; refresh the real ring still after approved GLB replacement.

## 9-inch Lebanese reference correction — 18 October 2026

The user flagged the 9-inch Lebanese against `lebanese-block-9.png`. The former source had generic smooth oval cuts and the common low camera angle made them read as shallow holes. This product now uses thirteen traced, tapered/rounded mouth silhouettes in the same 4 / 5 / 4 arrangement, with the small end cores and central end groove. Overall dimensions remain 400 × 225 × 200 mm; the other nine approved models are reused unchanged. The original supplied source is preserved; the corrected working geometry source is `artifacts/product-library-v2/corrected-sources/lebanese-9inch.blend`.

Reproduction: `scripts/trace_lebanese_9inch_reference.py` projectively rectifies the photographed top plane, thresholds/smooths thirteen opening regions and records convex smoothed profiles in `artifacts/model-review/lebanese-9inch-correction/traced-profiles.json`. `scripts/correct_lebanese_9inch.py` extrudes these profiles as actual bores and checks manifold topology, Euler −24 and all thirteen through-rays. Recipe: this product’s `geometry_recipe` in `docs/product-library-v2.json`. These contours follow visible image boundaries and remain visual estimates affected by the photo, not measured factory tooling. Unseen internal taper is not inferred.

The product-specific preview is higher and end-facing, matching the reference more closely. The website range uses the equivalent camera direction and a 0.76 camera zoom only for this product, restoring the existing view for other selections. Meet’s camera, shared parent rotation and all controls remain unchanged. The 9-inch top texture uses deterministic periodic patch quilting from the supplied top surface (seed 42018, 48 px patches, 24 px stride, 1024 px output), removing the obvious narrow-strip repetition; it does not generate a substitute product. Other family finishes are unchanged. Cavity occlusion is kept separate from unlit base colour and packed into the red channel of the roughness/metallic texture for glTF; there are still three embedded maps.

Updated working model, collection gallery, native product master and inherited layouts, web GLB, range fallback and actual-ring still are kept in sync. Evidence and side-by-side comparison are in `artifacts/model-review/lebanese-9inch-correction/`. Source/build, GLB and saved native structure checks cover this correction; browser test suites remain deferred, with hidden rendering used only for the required ring still.
