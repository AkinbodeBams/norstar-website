# Norstar project entry point

Read `docs/IMPLEMENTATION_HANDOFF.md` (start at section 0) and `README.md` before changing this project. The handoff records the current approved design, implementation, asset sources, FigCraft node map, pending work and verification commands. `docs/PROGRESS.md` contains history; historical entries do not override the current decisions below. New explicit user instructions take precedence.

## Current approved decisions (cinematic edition, 19 October 2026)

The owner rejected the previous direction (frame-stepped Forge video, hero vectors, inaccurate GLB blocks) and delegated a premium, cinematic rebuild. These decisions supersede the earlier list, which is archived in `artifacts/archive/2026-10-19-before-cinematic/`.

- Work in this Astro project only. The sibling `website` and `website-2` projects are separate.
- **Product geometry source of truth is the owner's `block catalogue.html`**, ported faithfully in `src/scripts/catalogue/geometry.ts` (procedural Three.js, no GLBs). Fourteen products: concrete, stone-dust and Lebanese hollow blocks (9 and 6 inch), interlock block, six interlocking pavers (I-shape, zigzag, hexagon, bow-tie, rectangular, cross) and the split-face square paver. Do not reshape profiles without the owner. The old GLBs in `public/models/` are no longer used.
- Hero: full-bleed `public/media/hero/` poster + video, derived from the owner's favourite "Industrial Concrete Block Machine Showcase" film (its first frame is that image). The video runs forward then in reverse (baked into `loop-1820/1100.mp4`) and loops while the hero is on screen; it pauses off screen (owner request, 19 Oct 2026; replaces "plays once, holds the last frame"). No hero vectors. 
- (Archived for now) The Forge: pinned canvas image sequence, 145 WebP frames per size in `public/media/forge/{d,m}/`, loaded coarse-to-fine. Four chapters in `src/content/forge-chapters.ts`; copy describes only what the footage shows.
- Range studio: categories → type → size/colour; drag-to-orbit, Single/Stack modes and physics "Knock it over" (cannon-es, lazy). Colours are previews only. Every selection has a prerendered `/products/[id]/` page for no-JS.
- Meet ring: all fourteen catalogue models on one parent ring, one revolution per 20 s, gold `#F4CD75` at 0.8 opacity, tone mapping off.
- Meet BlockForge plays the owner's Kling 3.0 film (`public/media/meet/`, scroll-scrubbed, timing in `src/content/story.ts`), dissolving its own top/bottom edges into the page navy. Deleting `public/media/meet/` falls back to the 3D build story: the Meet ring's blocks fall and build a house (pavers, hollow-block walls, Lebanese slab, stone-dust fence), driven by scroll. The Forge film and stack-and-knock scene are archived (off the page) at the owner's request. 
- **Dark only.** The light theme was retired at the owner's request (19 Oct 2026): no toggle, no `/light/` pages (the server 301-redirects old links), `theme-color` `#03173a`.
- **One continuous page.** Every section shares one navy (`--bg` `#03173a`, matched to the films' edges): no section backgrounds, divider lines, header bottom line or gradient bands between sections. Films dissolve only their own edges into that navy. No progress bars or gold scroll lines, and no 01/02/03 numbering.
- Keep “Building a responsible supply chain” before the enquiry; EPC page unchanged in content.
- **Find us** (`#find-us`, after the enquiry): 3D three.js map of Nigeria (Natural Earth borders, `scripts/prepare-map.mjs`) with a gold pin at 6.4462961, 3.573056 (Lekki); clicking the pin zooms in on those coordinates. Owner request, 19 Oct 2026.
- Email recipient is exactly `info@norstang.com`. Live delivery still needs server credentials. Never fabricate success or send real enquiries.
- No strength, weight, compliance or performance claims. Only nominal widths (9-inch 225 mm, 6-inch 150 mm) are shown.
- Exception: the **Strength and standards** section (`#standards`, between Meet BlockForge and the range) describes SON/NIS conformance and the production process at the owner's request. Its copy in `src/content/standards.ts` is draft pending owner confirmation; never add test figures the owner has not supplied.

## Assets, accessibility and design sync

- Preserve supplied product PNGs and Blender geometry. Do not generate substitute blocks, invent opening patterns, use flat PNG planes as real 3D, or add unverified strength/weight/performance claims.
- Keep lazy loading, hidden/offscreen pausing, reduced-motion static fallbacks, reserved layout space, native links and keyboard/touch controls intact.
- The editable design file is `Norstar — Website Design.figcraft`. Synchronise user-visible changes across its desktop/mobile light/dark layouts and the website, then save and inspect the result. Inspect the live document and control port first; node IDs and ports can change.
- FigCraft uses static supplied PNGs to describe the 3D layout. Actual WebGL, drag rotation and particle transitions live in the website. Keep handoff notes outside customer-facing frames.
- Update the consolidated handoff, motion/status documents and preview gallery when decisions change. Archive old directions clearly rather than letting them appear to be current requirements.
- Verify at 390, 768 and 1440 px in both themes when a responsive visual change warrants it. Run appropriate existing checks; use mocked email delivery. See the handoff for exact commands and what earlier verification did and did not test.

- The range studio's product lighting (`src/scripts/catalogue/studio.ts`: environment 0.3, hemisphere 1.05, sun 2.1, rim 1.3) is owner-approved. Do not change product colours or lighting without asking; fix performance by timing, not by changing the look.
