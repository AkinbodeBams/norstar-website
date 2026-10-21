# Strength and standards: picture prompts

The section's six pictures are numbered in the order of `src/content/standards.ts`. Until the generated pictures are ready, each point shows its catalogue render (9-inch hollow, stone-dust, Lebanese, interlock block, hexagon paver, square paver). The owner's site photos must not appear on the website: the machines are not installed yet, and the photos would not give the impression of an organised factory. They are references for generation only.

Higgsfield's MCP connection refused these prompts on 20 October 2026 because the account is on a free trial, which generates only on higgsfield.ai. To use them, generate on the website, then follow the swap-in steps below.

**Settings:** GPT Image 2.5, quality high, 2K, aspect ratio 4:3.

**Reference photos for generation only, never shown on the site** (from `NORSTAR-REBUILD-2026 - Copy/assets/machines`, none show people):
- **A:** `WhatsApp Image 2026-10-15 at 21.35.58.jpeg`: site, machine, conveyor and buildings.
- **B:** `WhatsApp Image 2026-10-15 at 21.36.10.jpeg`: machine close-up.
- **C:** `WhatsApp Image 2026-10-15 at 21.35.55 (1).jpeg`: yard, palms and machine.

**House rules:** no people (if one is ever needed, a Black Nigerian worker), no logos, no SON or NIS marks, no readable text, an ordinary daylight phone-photo look.

## 1. Made to the standard (references A, C)
Realistic photo, taken on a phone in natural daylight at the block factory yard shown in the reference photos (sandy ground, palm trees, the grey and yellow block-making machine soft and out of focus in the background). In sharp focus in the foreground: one freshly made grey 9-inch concrete hollow block with two cores standing on a worn steel inspection table, a steel vernier caliper resting across its top edge, and a closed plain dark grey ring binder beside it. No people, no hands, no logos, no readable text or labels anywhere. Ordinary documentary photo, slight lens imperfection, true colours, nothing glossy or stylised.

## 2. Strength you can test (no reference)
Realistic close-up photo inside a small concrete testing laboratory in Lagos, Nigeria: a grey concrete hollow block clamped between the steel platens of a hydraulic compression testing machine, a few fine hairline cracks just starting to run down its face, a little concrete dust on the lower platen, an analogue pressure gauge on the machine frame slightly out of focus. Plain painted walls, fluorescent and window daylight. No people, no hands, no logos, no readable brand names or text. Ordinary documentary photo taken on a phone, true colours, not stylised.

## 3. Every batch starts with measured materials (references A, C)
Realistic photo at the block factory yard shown in the reference photos (sandy ground, palms, grey and yellow block machine and conveyor in the soft background). In the foreground, raw materials neatly set out for one batch: a stack of plain grey paper cement bags with no printing, a clean heap of coarse sharp sand, a galvanised steel bucket of clear water, and a steel platform weighing scale with an analogue dial. A shovel leaning on the sand. No people, no hands, no logos, no readable text. Natural daylight, ordinary documentary phone photo, true colours, not stylised.

## 4. Vibrated and compacted (references B, A)
Realistic close-up photo of the exact grey and yellow block-making machine in the reference photos, in operation: the steel tamper head has just pressed down into the mould, and a row of fresh, damp, dark grey hollow concrete blocks sits on a wooden production pallet sliding out from under the mould, a light haze of cement dust in the air. Yellow hydraulic frame and grey steel exactly as in the references. No people, no hands, no logos or readable brand lettering (leave the machine panels plain). Daylight, ordinary documentary phone photo, true colours, not stylised.

## 5. Matured, not rushed (reference C)
Realistic photo in the sandy factory yard from the reference photo (palm trees and blue sky behind): long neat rows of freshly made grey hollow concrete blocks curing under a dark green shade net held up on wooden poles, the blocks darkened and wet, a garden hose lying on the sand with a fine spray of water still falling over the nearest blocks, droplets catching the morning sunlight. No people, no hands, no logos, no readable text. Ordinary documentary phone photo, true colours, not stylised.

## 6. Checked before it leaves (reference A)
Realistic close-up photo at the block factory yard from the reference photo (soft out-of-focus sandy yard and machinery behind): a yellow steel tape measure laid across the width of one cured grey 9-inch concrete hollow block on a pallet stack, the metric blade clearly reading 225 mm exactly at the far edge of the block. Clean straight edges and true faces on the block. No people, no hands, no logos, no brand name on the tape. Natural daylight, shallow depth of field, ordinary documentary phone photo, true colours, not stylised.

## Swapping a picture in
1. Before using a generated picture, check it for warped text, extra or melted parts, wrong block shapes (two cores for the 9-inch hollow block) and anything that looks generated.
2. Save it as `assets/standards/standard-N.jpg` (or `.png`) and delete the old `standard-N` file in that folder.
3. Run `node scripts/prepare-standards-images.mjs`. It writes the 1600 px and 900 px WebP files to `public/media/standards/`.
4. Update that point's `alt` in `src/content/standards.ts` so it describes the new picture.
5. Check the result with `node scripts/verify-standards.mjs <base>`.
