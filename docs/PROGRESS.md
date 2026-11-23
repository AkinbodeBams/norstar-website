# Norstar implementation progress

**20 October 2026 — researched block applications and standards relocation, continuous-3D only.** Added practical-use captions for concrete, stone-dust and Lebanese wall blocks, hexagon pavers and square pavers. Hexagon is the sole interlocking example. Moved all six existing standards passages after the range, using the shared background, typography, ambient field and reveals. The floating scene keeps the existing engine, geometry, materials, lighting, track heights and story handoff. Sources and claim boundaries are recorded in `docs/BLOCK_USE_RESEARCH.md`; the existing standards statements remain draft pending owner confirmation. New integration check: `scripts/verify-block-uses.mjs`. FigCraft document control remains disabled.

Copy refresh deployed to `norstar-continuous-3d` as version `1d19141a-8128-4562-b2ef-78203b3d5a55`. Live homepage matches the checked build exactly; previous version `ed7bfa65-d21f-4f17-a43e-6ff00b25a297` is the rollback point. Other Workers were not deployed.

**20 October 2026 — continuous-3D text-only refresh.** Applied the owner's approved visitor-facing copy to the hero, Meet introduction, range instructions, Norstar introduction, enquiry guidance and one Standards heading. Eleven strings changed across six source files. No changes to graphics, animation, CSS, assets or runtime logic. Astro check and scratch production build passed; introduction reviewed at 390, 768 and 1440 px with no horizontal page overflow. Captures: `artifacts/verification/copy-refresh/`. FigCraft sync unavailable (document control disabled). See handoff section 0.

Latest mobile preview deployment: c2d05bec-aa57-4de7-9707-e1d625211536, 19 October 2026. Live verification matched the built homepage and approved MP4, confirmed HTTP 206 range delivery, 1.5x looping playback with decoded frames and zero mobile image-sequence requests, all 14 product routes and invalid-enquiry handling. The original production homepage SHA-256 remains 4dc24f52f04f38f7780379b1651282dd18ecf4e558a9a23717759729c6f6a1d2. Reports: artifacts/verification/mobile-inline/results.json and live.json. Type check: 110 files, zero errors, four existing hints. Build passed with existing lazy-chunk advisory. Physical phones and native Safari remain untested; native FigCraft sync is pending because no session was available.

**Mobile inline-video preview (CURRENT on branch mobile-inline-video, 19 October 2026):** the owner requested a separate branch and live Cloudflare site to try normal video playback in Meet BlockForge on phones. This branch deploys only to Worker norstar-mobile-preview at https://norstar-mobile-preview.galaxysailor.workers.dev in galaxysailor@icloud.com. It has its own SESSION namespace (29d3af60b10947698f63ca678e999d70). The original Worker norstar-blockforge remains on rollback version 57458bb2-23c0-4c5c-8422-6d4727890afd. Baseline source snapshot on this branch: 3fb792c.

On coarse-pointer devices or initial widths below 900 px, the section uses a 25.04 s native H.264 video, 960 x 542, 24 fps, 3,772,209 bytes, encoded from all 601 approved desktop WebP frames. There is no pinned mobile track, canvas drawing, scroll seeking, image-frame fetching or render loop for this film. It plays muted and inline when at least 25% of the video is visible, pauses offscreen/hidden, runs at 1.5x speed and loops automatically. Hover or a finger hold pauses it; leaving/releasing resumes. Space/Enter held on the focused film provides the same keyboard interaction. Pointer cancellation and lost capture release the hold without blocking native vertical scrolling. There are no Pause/Replay buttons or visible Read Story disclosure. Captions follow video time. Reduced motion and Save-Data require a tap. Blocked autoplay exposes Play; failed video keeps the poster and product link. No-JS offers the poster and direct Watch link. A Tap to play overlay appears only when reduced motion, Save-Data or autoplay policy requires explicit playback. The full frame is shown without cropping. Desktop keeps the prior scroll renderer. Mode is selected at page load; touch landscape remains in mobile mode.

The film is served at /api/meet-film with explicit HTTP single-range delivery from the fixed approved asset (full/HEAD, 206, 416, suffix/open-ended ranges and If-Range). This corrects the static asset response that returned 200 for media range probes. Range behavior has a dedicated check: npx tsx scripts/verify-video-response.ts.

Files: src/pages/api/meet-film.ts, src/lib/video-response.ts, src/env.d.ts, src/components/MobileMeetFilm.astro, src/scripts/mobile-meet-video.ts, src/styles/mobile-meet.css, public/media/meet/mobile-inline.mp4. Existing BuildStory imports the mobile initializer before the original renderer, which skips the mobile section. Other page sections, product geometry, lighting and email behavior are unchanged. npm run deploy on this branch targets the preview; no production promotion is authorized by this experiment. Keep noindex until a domain is approved.

Verification: npm run check, npm run build, node scripts/verify-mobile-inline.mjs (390/768 touch, 1440 desktop; real media playback progression, zero mobile sequence requests, hold/release/cancel, hover, keyboard hold, looping/re-entry, reduced motion, Save-Data, blocked autoplay/video, no-JS). Reports/captures: artifacts/verification/mobile-inline/. These are Chromium browser checks, not physical iPhone/Pixel or native Safari acceptance. Native FigCraft sync is pending: no connected document session or running FigCraft control process was available. Existing cinematic sync debt also remains. Preview gallery: artifacts/previews/mobile-inline-video.html.

## Mobile film rollback - 19 October 2026 (current)

**Mobile performance rollback - 19 October 2026 (CURRENT):** the owner reported that the mobile worker update made the animation worse on phones. Cloudflare has been restored to the previous Downloads-project version 57458bb2-23c0-4c5c-8422-6d4727890afd at 100% traffic. The rejected version was 9cb2e386-7117-45f6-a4a7-0778b92357c4. The source uses the prior shared canvas film renderer again, including its original frame buffering and adjacent-section loading. The original mobile lag remains unresolved.

The rejected worker moved decoding/drawing off the main thread, reduced the full-frame buffer to twelve images with two concurrent loads, and capped progress messages at 30 Hz. Its synthetic page-frame and memory measurements did not establish visual film tracking or physical-phone smoothness. Do not treat those measurements or endpoint smoke checks as acceptance. Source and test scripts from the rejected change are archived in artifacts/archive/2026-10-19-rejected-mobile-worker/; existing mobile-film*.json reports and the performance gallery are historical evidence only. Verify actual displayed-frame progression under touch scrolling and network load before proposing another mobile change. Runtime rollback does not change the approved design; existing native cinematic sync remains pending.

## Cloudflare deployment — 19 October 2026 (initial deployment)

- The owner selected `C:/Users/bbamz/Downloads/website-3` as the actual project. It replaces the earlier Desktop deployment at https://norstar-blockforge.galaxysailor.workers.dev. Future deployments must use this Downloads project.
- Verified Cloudflare login: `galaxysailor@icloud.com`, account `a74f65be30c4977205ab033bac28d59f`. Worker `norstar-blockforge`, deployed version `57458bb2-23c0-4c5c-8422-6d4727890afd`. No custom domain. `SITE_URL` remains unset, retaining noindex and an empty sitemap.
- Cloudflare adapter replaces Node, using nodejs_compat and Node prerendering. Existing SESSION namespace is reused. `npm start` previews Workers on 4323; `npm run deploy` rebuilds and deploys. The enquiry retains its 16 KiB request cap, including streamed requests.
- Type check: 102 files, zero errors and four existing unused-variable hints. Cloudflare production build, 16-page SEO check and mocked enquiry verification passed. Existing lazy-chunk advisory remains. Live checks passed: exact homepage build hash, all 14 product routes, EPC, matching media hashes, retired-light redirect, API validation/origin/streamed-body safeguards, plus reduced-motion browser layout and category selection at 390/768/1440 with no page errors. Evidence: `artifacts/verification/cloudflare.json` and `deployed-*.png`. These are hosting smoke checks, not full motion or real-device acceptance.
- No content, lighting, geometry or motion changes for hosting; native design and preview gallery need no hosting-specific edits. Email delivery remains unconfigured (`RESEND_API_KEY`, `ENQUIRY_FROM` required as Wrangler secrets); no real enquiries sent. Reviews remain intentionally inactive. Real-device/Safari/Firefox checks remain pending.

## Next-session starting point — 18 October 2026

- Continue **existing Astro app** at `C:/Users/bbamz/Desktop/norstar/website-3`; do not scaffold another app or edit sibling projects. Build pack: `C:/Users/bbamz/Desktop/norstar-build-pack`.
- Read `AGENTS.md`, `README.md` and `docs/IMPLEMENTATION_HANDOFF.md`. This snapshot supersedes historical deferred-browser/placeholder notes below.
- Phase 3 film implemented and Chromium checks passed; final acceptance still pending native sync and real-device checks. Do not mark all phases complete.
- **SEO/share slice complete:** canonical, Open Graph/Twitter, JSON-LD Organization, robots.txt, sitemap.xml with optional build-time `SITE_URL`. `npm run verify:seo` validates 24 pages, theme canonicals, product metadata, crawl output and SITE_URL acceptance/rejection. No-domain build emits `noindex, nofollow` and empty sitemap; configured origin emits absolute URLs and robots allow.
- Passed: `check` (51 files, zero diagnostics), production `build` (existing >500 kB chunk advisory), `verify:forge`, `verify:page` against development and production preview, `verify:assets`, `verify:enquiry`, and both SEO modes. SEO browser inspection confirmed configured and no-domain heads, crawl endpoints and product/EPC routes; production page regression passed at 390/768/1440 px in both themes. No production deployment, real email or commit.
- SEO launch work still pending: approved production origin and matching `security.allowedDomains`, favicon/app icons if required, wider Lighthouse/accessibility/security audit. Existing chunk advisory remains.
- SEO verification modes require separate matching builds: run `npm run build` then `npm run verify:seo` for no origin; rebuild with `SITE_URL=https://example.test` and pass the same origin to `verify:seo` for configured mode. Rebuild without SITE_URL afterward.
- Evidence: `artifacts/forge-film/browser/results.json`, `artifacts/verification/page.json`, media metadata under `artifacts/forge-film/`. Current gallery has 16 Forge chapter captures; its generator is stale and will discard gallery-only film additions if regenerated unchanged.
- Commands must target app explicitly when session starts in build pack: use `npm --prefix C:/Users/bbamz/Desktop/norstar/website-3 ...`. `verify:page` defaults to port 4323; set `PREVIEW_URL` to actual running server. Start HTTP servers through preview tooling.
- Preserve approved hero bytes/gradients, ten-product ring, product geometry/range interactions, themes and existing `/epc/`/product routes. Process claims and strength pills remain hidden. Do not restore rejected Forge particles.

## Historical revision — 17 October 2026

- Replaced the hero with the latest supplied WebP, copied unchanged to `public/images/factory-photo.webp` (1672 × 941). The previous PNG revision is superseded.
- Set the shared orbit guide to gold `#F4CD75`, opacity 0.8, with tone mapping disabled. Regenerated `complete-ring-gold.png` from all ten real GLBs.
- Saved the same changes, extended dark gradients and static Forge placeholder in all four native FigCraft layouts. Rejected Forge storyboards are explicitly archived.
- Added `AGENTS.md` and `docs/IMPLEMENTATION_HANDOFF.md` as the consolidated entry point for future LLM implementation work.
- Extended the dark navy overlay farther across the desktop image and down the mobile hero. Light-theme overlay rules are unchanged.
- Replaced The Forge's particle sequence, phase controls and pinned canvas with a responsive static film placeholder. No Forge runtime is imported. Scroll-controlled video is planned for later, pending the video asset.
- Explore the range and its product components, models and interactions are unchanged.
- Earlier Forge screenshots and verification results below describe the superseded particle prototype. Current captures use the `forge-placeholder-` prefix.
- Previous PNG/Forge revision verification passed: production build and type checks; 390, 768 and 1440 px in both themes; replacement image matches the attachment byte-for-byte; no horizontal overflow, Forge canvas, runtime or pinning; product-range selection still works. Report: `artifacts/verification/hero-forge-revision.json`. Product-range component and script hashes are unchanged.

- Latest WebP/gold revision verified: zero type errors/warnings/hints, production build success, six viewport/theme browser states, exact source/native WebP bytes, 12 inherited gold guides, four saved native film placeholders and unchanged range source hashes. The full revolution measured 20.00 s using paired animation-frame timestamps; offscreen/hidden pause, lazy loading and all four fallback cases passed. Reports: `artifacts/verification/webp-gold-revision.json` and `meet.json`.

## 18 October 2026 — Phase 3 Forge film implemented

User-approved scroll film replaces the static placeholder. Astro, design foundations, routes, hero and approved range are preserved. Active files: `src/components/Forge.astro`, `src/scripts/forge-film.ts`, `src/content/forge-chapters.ts`, `strength.config.ts`; preparation/checks: `scripts/prepare-forge.mjs`, `scripts/verify-forge.mjs`. Rejected particles remain archived. Process claims and pills remain hidden pending owner approval.

Encoded duration: 10.875 s. Desktop 1280×720: 7,544,206 bytes; small 854×480: 2,960,158 bytes. H.264 GOP 2, no B-frames, faststart; first/final WebP posters and retained source/inspection metadata are in `public/` and `artifacts/forge-film/`. Dedicated Chromium suite passed 320/390/768/1440 in both themes, forward/back seek, anchors, reduced motion, no-JS, blocked/2g/landscape video, and lifecycle (hidden pause, offscreen pause, motion preference toggle). Astro check: 49 files, zero errors/warnings/hints. Production build succeeded with the existing >500 kB chunk warning.

Full-page regression passed all six viewport/theme combinations against development preview (`PREVIEW_URL=http://localhost:4321`): ten product selections/controls, mocked form, reduced motion, native links and API rejection. Asset and enquiry suites passed; no real email was sent. Production-preview full-page verification remains untested. Native FigCraft sync is blocked (no edits); real devices/Safari/Firefox remain untested. Phase 5 live email is blocked by credentials. Phase 7 launch/deployment remains incomplete. Earlier captures and reports below remain historical; film evidence: `artifacts/forge-film/browser/results.json`.

## 18 October 2026 — Phase 7 SEO/share readiness

Added optional validated build-time `SITE_URL`, shared canonical/Open Graph/Twitter/Organization metadata, product-specific titles/descriptions, and prerendered robots/sitemap endpoints. No visible design, product data, assets or native layouts changed. No dependencies added.

`check` passed for 51 files with zero diagnostics; production build succeeded with the existing large lazy Three.js chunk advisory. Separate no-origin and `https://example.test` builds passed the SEO assertions across 24 HTML pages and 12 configured sitemap URLs. Production browser inspection confirmed head values, valid crawl responses, light-product canonical mapping and EPC metadata with no console errors. Full-page production regression passed 390/768/1440 px in both themes, ten products/controls, mocked form, reduced motion, no-JS links and invalid/cross-origin API rejection. Evidence: `artifacts/verification/page.json` and refreshed `artifacts/previews/` captures. This does not constitute a full EPC visual, Lighthouse, accessibility or real-device audit.

Restored the no-domain build and reran SEO assertions successfully. Stopped this session's temporary production preview and restored the build-pack launcher. No deployment, real email or commit. Approved production origin, host configuration and wider launch acceptance remain pending.

## Next session — remaining work priority

**Phase 5 — Enquiry live delivery**
- Configure `RESEND_API_KEY` and `ENQUIRY_FROM` (verified sender) in hosting environment; add to `.env` for local testing
- Test a real submission reaches `info@norstarbf.com` with all fields (plain text + HTML)
- Verify success message replaces form with "Send another enquiry" preserving no data; failure preserves input
- Ensure honeypot and rate-limit still function; no API key in client bundle

**Phase 7 — Polish, performance, SEO, launch**
1. Performance: Lighthouse mobile on `/` and `/epc/`. Targets: LCP < 2.5 s, CLS < 0.05, TBT low. Confirm Three.js/GLBs/video load on demand. Cache headers for `/models`, `/video`, `/images` (immutable, versioned).
2. Accessibility: axe automated + manual keyboard walkthrough of every control; screen-reader labels for theme switch, menu, family/size links, rotate buttons, form; contrast both themes; reduced motion everywhere.
3. Cross-browser/device: Chrome, Safari (desktop + iOS), Firefox, Android Chrome; 320, 390, 768, 1024, 1440, 1920 px; landscape phones.
4. Resilience: WebGL disabled, JS disabled, slow 3G, offline mid-load, video blocked.
5. SEO/share infrastructure is implemented and tested. Before launch, set approved build-time `SITE_URL`, configure deployment hostname separately, verify real-domain crawl/share responses, and review app-icon requirements. Existing SVG favicon and `lang` are retained.
6. Claims review: print DRAFT lines from `BUILD_STATUS.md`/`PROGRESS.md` for owner to confirm; remove unconfirmed sentences.
7. Security/privacy: env vars, form abuse protection, security headers, no stray `console.log`, no third-party requests except self-hosted fonts.
8. Deploy: connect to hosting (Vercel or Node), set env vars, run production test enquiry, set domain, redirect `www`, verify HTTPS.
9. Handoff docs: update `README.md` (run, build, regenerate ring fallbacks, replace video/models, update copy) and `docs/IMPLEMENTATION_HANDOFF.md`.

**Blocked items / open questions**
- Resend API key and verified sender email needed for Phase 5 live delivery
- Hosting / deployment target not yet chosen
- Owner sign-off on all DRAFT strength copy (Phase 3 chapter text + strength strip + optional figures)
- Native FigCraft sync blocked: need visible FigCraft window and live-safe backup before sync
- Browser testing on iOS Safari / Android Chrome for Forge scroll scrub (Phase 3 acceptance) was deferred; must be done

## Reference and scope

The supplied `Norstar — Website Design.fig` and the connected FigCraft document were inspected before implementation. The `.fig` is the supplied design reference; the current `.figcraft` contains the extended page sequence and product/state components. `blockforge-preview.html` supplies interaction ideas only. Its placeholder logo, geometry, review controls, anatomy and wall demonstration are excluded.

This directory had no application source. The two sibling applications are Next projects, not Astro. A new Astro application now lives here; neither sibling was modified.

## Asset preparation — complete

- Blender 5.2.2 opened all ten supplied masters and baked their procedural base colour and tangent-space normal textures at 1024 × 1024.
- Ten GLBs are in `public/models/`. Each contains one product mesh and embedded textures. Studio floors, cameras, lights and animation tracks are excluded.
- Original metre dimensions, modifiers, grooves and openings are preserved. All models share physical scale; paving units are naturally smaller than masonry blocks.
- `npm run verify:assets` passes: source dimensions, manifold topology/opening count, embedded texture maps and tangent attributes, no animation/camera/light content.
- Source Blender files and supplied product PNGs remain unchanged. The real factory image and original logo were extracted from the supplied design.

## Meet BlockForge — implemented and verified

Implemented: all ten meshes arranged on one parent ring; parent rotates once per 20 seconds; fixed camera and copy; desktop two-column and mobile text-first layouts; both themes; lazy renderer/model loading; offscreen and hidden-tab pause; static complete-ring image for reduced motion, WebGL failure, load failure and no JavaScript; reserved layout space and decorative, inert canvas.

The fallback is a capture of the actual GLB ring, rather than flat images posed as 3D. No individual model turntable runs.

Verification passed before later-section implementation began: 390, 768 and 1440 px in both themes; all ten physical dimensions and material maps; full revolution with projected bounds staying inside the frame; offscreen and controlled hidden-document pause; lazy loading; reduced motion, no WebGL, model failure and no-JavaScript fallbacks. The measured revolution was 19.22 seconds in headless Chromium (the runtime rate is exactly 2π / 20 per active second). Evidence is saved in `artifacts/verification/meet.json` and captures in `artifacts/previews/`.

## Later sections — implemented after Meet verification

1. The Forge: historically, static film placeholder replaced the rejected particle prototype. Phase 3 scroll-controlled film was implemented on 18 October 2026; see current entry above. Hero remains independent.
2. Product range: five families, ten size variants, drag and keyboard rotation, 1.3-second real-mesh dissolve/reform selection. Native links resolve to twenty prerendered theme/product pages without JavaScript.
3. Enquiry: labelled form, client/server validation, field errors, sending state and real provider response handling. User-confirmed destination: info@norstarbf.com. Live delivery is still pending `RESEND_API_KEY` and a verified `ENQUIRY_FROM`; unconfigured submissions explicitly say they were not sent. Input is retained on failure. No real email was sent during verification.

The wider Norstar purpose section and footer are present. “Building a responsible supply chain” belongs there.

## Earlier verification — before the film-placeholder revision

- `npm run check`: zero errors, warnings or hints.
- `npm run build`: success; 22 prerendered pages and one on-demand enquiry endpoint. Three.js produces a lazy-chunk size advisory, not a build failure.
- `npm run verify:assets`: all ten GLBs pass. All ten static product PNGs are byte-identical to their supplied originals; hashes are in `artifacts/verification/original-pngs.json`.
- `npm run verify:browser`: Meet at 390 / 768 / 1440 px in both themes, complete ring bounds over a revolution, physical proportions, texture assignment, fixed camera, lazy loading, offscreen pause, controlled hidden-document event and four fallback cases. The repeat measurement was 19.18 s, consistent with an approximately 20 s turn. Hidden-state testing uses a controlled browser visibility event rather than a physical tab switch.
- `npm run verify:page`: all six viewport/theme combinations, four Forge states each, all ten product selections each, no horizontal overflow, drag/button rotation, product-to-enquiry selection, client validation and honest failed-delivery handling. Reduced motion removes pinning/particles and imports no GLBs. Native keyboard links work without JavaScript, retaining the selected light-theme product page.
- `npm run verify:enquiry`: shared validation, exact recipient, provider receipt requirement, rejection, network failure and missing configuration, with a mock transport and no email sends.
- Final lifecycle checks passed for repeated reduced-motion changes, pointer-listener cleanup after viewer recreation, actual WebGL context loss, Forge/range fallbacks with WebGL disabled, mock client success handling, and all 13 images in the preview gallery. Evidence: `artifacts/verification/lifecycle.json`.

Reports are in `artifacts/verification/`. The production preview and browser gallery are separate local services; the gallery is outside the customer-facing site. Ring, product-selection and Forge film motion run in the website. Native FigCraft layouts still show the earlier static placeholder because film sync is blocked.

## Visual review still required

Opening sizes, grooves and concrete surface texture remain approximations in the supplied models requiring final product review. No strength, weight or performance claims have been introduced. Web lighting and baked textures approximate Blender's procedural shading; there is no studio environment in the exported assets.

## 17 October 2026 — supply chain before contact; EPC page

Moved the Norstar supply-chain introduction before enquiry and renumbered these sections 05/06. Its CTA opens a dedicated EPC page in both themes. Added the three stages, handoff explanations, BlockForge connection and contact CTA using the reference as conceptual guidance. Split purpose from the shared footer; footer links resolve to homepage sections from the EPC page. Synced all four native homepage layouts and added four EPC layouts. Browser testing explicitly deferred by the user; native design inspection and type/build checks cover this revision. No emails sent.

## Light-theme correction — 17 October 2026

The supply-chain section and shared footer now follow the selected theme. Removed fixed navy surfaces, white text and dark-theme supporting colours from these sections in favour of the existing background/panel/foreground/muted/gold/border tokens. The footer uses both supplied logo variants, switched with the existing theme selectors. Light uses warm ivory surfaces, navy text and muted slate; dark retains its original appearance. Updated both light native component masters and their inherited homepage/EPC layouts; preserved current live document edits. Refreshed native previews. Browser testing remains deferred at the user’s request.

## 17 October 2026 — isolated hollow 6-inch review study

Investigated the perceived taper: source outer dimensions match at top/bottom (450 × 150 mm, height 225 mm). Prepared a separate Blender sample preserving core/groove geometry, using a 0.6 mm bevel and separate PNG-derived top/side concrete materials. Material maps retain local surface detail after broad illumination normalisation; inferred bump and roughness remain approximations. Deliverable folder: `artifacts/model-review/hollow-6inch-v1/`. Website/source masters remain unchanged; this candidate awaits user review.

## Product library V2 — collection approved from hollow sample

Extended the approved PNG-derived finish to all ten source models, keeping five distinct family materials and the source mesh geometry. Packed `.blend` files, transparent renders, preserved source copies/references, provenance and geometry reports are in `artifacts/product-library-v2/`. Added a repeatable creation guide, machine-readable properties and future-interlock intake template. Replaced all ten reusable native product masters and refreshed the four homepages/rings plus forty range states, with an internal native property catalogue. Corrected FigCraft inherited image dimensions after insertion. Production GLBs and fallback renders are now synchronised to the approved V2 finish; supplied original PNGs remain unchanged. Browser test suites stay deferred.

## 9-inch Lebanese reference correction — 18 October 2026

The user flagged the 9-inch Lebanese against `lebanese-block-9.png`. The former source had generic smooth oval cuts and the common low camera angle made them read as shallow holes. This product now uses thirteen traced, tapered/rounded mouth silhouettes in the same 4 / 5 / 4 arrangement, with the small end cores and central end groove. Overall dimensions remain 400 × 225 × 200 mm; the other nine approved models are reused unchanged. The original supplied source is preserved; the corrected working geometry source is `artifacts/product-library-v2/corrected-sources/lebanese-9inch.blend`.

Reproduction: `scripts/trace_lebanese_9inch_reference.py` projectively rectifies the photographed top plane, thresholds/smooths thirteen opening regions and records convex smoothed profiles in `artifacts/model-review/lebanese-9inch-correction/traced-profiles.json`. `scripts/correct_lebanese_9inch.py` extrudes these profiles as actual bores and checks manifold topology, Euler −24 and all thirteen through-rays. Recipe: this product’s `geometry_recipe` in `docs/product-library-v2.json`. These contours follow visible image boundaries and remain visual estimates affected by the photo, not measured factory tooling. Unseen internal taper is not inferred.

The product-specific preview is higher and end-facing, matching the reference more closely. The website range uses the equivalent camera direction and a 0.76 camera zoom only for this product, restoring the existing view for other selections. Meet’s camera, shared parent rotation and all controls remain unchanged. The 9-inch top texture uses deterministic periodic patch quilting from the supplied top surface (seed 42018, 48 px patches, 24 px stride, 1024 px output), removing the obvious narrow-strip repetition; it does not generate a substitute product. Other family finishes are unchanged. Cavity occlusion is kept separate from unlit base colour and packed into the red channel of the roughness/metallic texture for glTF; there are still three embedded maps.

Updated working model, collection gallery, native product master and inherited layouts, web GLB, range fallback and actual-ring still are kept in sync. Evidence and side-by-side comparison are in `artifacts/model-review/lebanese-9inch-correction/`. Source/build, GLB and saved native structure checks cover this correction; browser test suites remain deferred, with hidden rendering used only for the required ring still.

## 19 October 2026 — Cinematic rebuild
Owner rejected the frame-stepped Forge, hero vectors and inaccurate blocks, and delegated a premium redesign. Rebuilt hero (owner's machine film push-in), canvas scroll film, press band, procedural catalogue models (from the owner's `block catalogue.html`) for the ring and a new interactive range studio with stack/knock-over physics and colour previews. Previous source archived in `artifacts/archive/2026-10-19-before-cinematic/`. Details in handoff section 0.

Rollback verification (19 October 2026): type check and production build passed. Live homepage and all 7 script entry points match the restored Downloads build byte-for-byte; rejected mobile worker is absent. Evidence: artifacts/verification/mobile-film-rollback.json. Original mobile lag remains unresolved; no physical-device retest performed.
