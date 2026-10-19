# Product asset provenance

Source: the supplied `norstar-3d-product-models.zip`, extracted under `.codex-qa/product-assets/norstar-3d-products/`. Blender masters and original PNGs were read without editing them. The supplied model pack is authoritative for the exported geometry and dimensions.

| GLB | Length × width × height, mm | Openings / form |
| --- | --- | --- |
| hollow-6inch | 450 × 150 × 225 | Two top cores, closed long sides |
| hollow-9inch | 450 × 225 × 225 | Two top cores, closed long sides |
| lebanese-6inch | 400 × 150 × 200 | Nine staggered openings, including short end openings |
| lebanese-9inch | 400 × 225 × 200 | Thirteen openings in a 4 / 5 / 4 pattern |
| stone-dust-6inch | 450 × 150 × 225 | Two cores, darker material |
| stone-dust-9inch | 450 × 225 × 225 | Two cores, darker material |
| interlock-60mm | 200 × 100 × 60 | Grooved rectangular solid |
| interlock-80mm | 200 × 100 × 80 | Grooved rectangular solid |
| paver-60mm | 200 × 200 × 60 | Square slab, shallow cross joint |
| paver-80mm | 200 × 200 × 80 | Square slab, shallow cross joint |

## Export process

Blender 5.2.2 background automation opened each master at frame 1. The sole product mesh was selected by its turntable-empty parent, unparented with its world transform preserved, and had its existing modifiers applied. The 200 m studio floor, cameras and lights were excluded. The mesh was triangulated and UV-unwrapped for texture baking, without changing its surface or dimensions.

Cycles CPU baked the procedural base colour and tangent-space normal into 1024 px PNGs. The exported Principled material uses those maps, the source roughness, zero metallic and restrained specular. GLBs embed both images, normals, tangents and product metadata. glTF uses metres, +Y up. Mesh dimensions therefore read X=length, Y=height, Z=width in Three.js.

Individual rotation keyframes remain in the `.blend` masters. GLBs intentionally contain no animation tracks; the Meet scene rotates only its parent ring. Neither runtime normalises individual products to a common size.

`scripts/export_products.py` reproduces the bake/export from the extracted source. `public/models/export-manifest.json` records dimensions, opening counts, topology, mesh counts, texture details, byte sizes and export times. `npm run verify:assets` validates these properties and the GLB structure.

## Design assets and fallback images

The authentic company logo was extracted from the supplied design archive. The hero uses the user's latest supplied WebP, copied byte-for-byte to `public/images/factory-photo.webp` on 17 October 2026, without recompression or artificial sharpening. It is 1672 × 941 pixels; SHA-256 `ff24e0323f819da536c8b336b177e8168144af623a3eda1c4175266a0b53828c`. The same bytes are embedded in all four native FigCraft hero layouts. Earlier PNG and extracted photos are unused historical references. The product PNGs in `public/products/` are byte-for-byte copies of the supplied previews; their original studio backgrounds are retained. The Meet fallback, `public/images/complete-ring-gold.png`, includes the gold guide and is a still capture of the actual complete GLB ring with a transparent background, suitable for both themes. No PNG plane is used by any real-time scene.

## Final review

The pack's `START-HERE.md` identifies the models as website visualisations, not measured mould tooling. Opening sizes, wall/web thicknesses, grooves, unseen end details and surface textures are estimates. Paving mould footprints and the selected 60/80 mm variants remain subject to confirmation. These source approximations are preserved, not silently redesigned during export. Baked shading and web lighting approximate Blender's procedural material appearance. No strength, weight, compliance or performance claims are inferred from these models.

## Product library V2 — approved native/design collection

New working models/renders: `artifacts/product-library-v2/models/` and `renders/`. Preserved masters: `source-models/`; supplied PNG references: `references/`; derived maps: `textures/`; source hashes and patch coordinates: `texture-provenance.json`. All ten models retain source vertices/dimensions/holes/grooves and pack their six maps. Native component images are SHA-256 matched to the corresponding Blender RGBA renders. Material bump and roughness are estimates from source luminance. Family colours, real-unit UV tile sizes, maximum 0.6 mm bevels and render settings are in `docs/product-library-v2.json`; new mould intake is in `docs/new-interlock.template.json`. These derived images replace the native product references while originals remain preserved. Production GLBs now contain V2 base-colour, tangent-normal and roughness maps. Range fallbacks use `public/product-renders/`; the complete-ring fallback is refreshed from the actual GLB renderer. Supplied PNG originals remain preserved.

## 9-inch Lebanese reference correction — 18 October 2026

The user flagged the 9-inch Lebanese against `lebanese-block-9.png`. The former source had generic smooth oval cuts and the common low camera angle made them read as shallow holes. This product now uses thirteen traced, tapered/rounded mouth silhouettes in the same 4 / 5 / 4 arrangement, with the small end cores and central end groove. Overall dimensions remain 400 × 225 × 200 mm; the other nine approved models are reused unchanged. The original supplied source is preserved; the corrected working geometry source is `artifacts/product-library-v2/corrected-sources/lebanese-9inch.blend`.

Reproduction: `scripts/trace_lebanese_9inch_reference.py` projectively rectifies the photographed top plane, thresholds/smooths thirteen opening regions and records convex smoothed profiles in `artifacts/model-review/lebanese-9inch-correction/traced-profiles.json`. `scripts/correct_lebanese_9inch.py` extrudes these profiles as actual bores and checks manifold topology, Euler −24 and all thirteen through-rays. Recipe: this product’s `geometry_recipe` in `docs/product-library-v2.json`. These contours follow visible image boundaries and remain visual estimates affected by the photo, not measured factory tooling. Unseen internal taper is not inferred.

The product-specific preview is higher and end-facing, matching the reference more closely. The website range uses the equivalent camera direction and a 0.76 camera zoom only for this product, restoring the existing view for other selections. Meet’s camera, shared parent rotation and all controls remain unchanged. The 9-inch top texture uses deterministic periodic patch quilting from the supplied top surface (seed 42018, 48 px patches, 24 px stride, 1024 px output), removing the obvious narrow-strip repetition; it does not generate a substitute product. Other family finishes are unchanged. Cavity occlusion is kept separate from unlit base colour and packed into the red channel of the roughness/metallic texture for glTF; there are still three embedded maps.

Updated working model, collection gallery, native product master and inherited layouts, web GLB, range fallback and actual-ring still are kept in sync. Evidence and side-by-side comparison are in `artifacts/model-review/lebanese-9inch-correction/`. Source/build, GLB and saved native structure checks cover this correction; browser test suites remain deferred, with hidden rendering used only for the required ring still.
