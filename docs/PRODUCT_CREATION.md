# Norstar product creation specification

The client approved the 6-inch hollow-block PNG-derived finish and requested it across the existing ten products, followed by replacement in the editable native design. This guide records the repeatable method for additional interlock designs. The machine-readable recipe is [product-library-v2.json](product-library-v2.json).

## Library and scope

- Editable new models: `artifacts/product-library-v2/models/<product-id>.blend`.
- Transparent renders: `artifacts/product-library-v2/renders/<product-id>.png`.
- Supplied references, preserved byte-for-byte: `artifacts/product-library-v2/references/`.
- Derived material maps: `artifacts/product-library-v2/textures/<family>/`.
- Per-product geometry/material reports sit beside each `.blend`; `manifest.json` consolidates them.
- Original source copies are preserved in `artifacts/product-library-v2/source-models/`; the earlier extracted masters under `.codex-qa/product-assets/norstar-3d-products/models/` are also unchanged. Rebuilding the collection uses the durable source copies, not an ignored cache.
- Native design: `Norstar — Website Design.figcraft`. Static transparent renders describe the real geometry; they are not flat substitutes for website 3D.
- Production GLBs now use the same V2 materials, with baked base-colour, tangent-normal and roughness maps. Website fallbacks use the new transparent renders under `public/product-renders/`; supplied original PNGs remain unchanged under `public/products/`. Previous production assets are backed up under `artifacts/product-library-v2/website-before-v2/`.

## Existing product properties

Dimensions are **length × width × height**, in millimetres. These preserve the supplied website visualisation models, rather than claiming measured mould tooling.

| Product | Dimensions, mm | Through-cores | Shape to preserve |
|---|---|---|---|
| Hollow 6 inch | 450 × 150 × 225 | 2 | Rounded rectangular cores; closed long sides; existing end grooves |
| Hollow 9 inch | 450 × 225 × 225 | 2 | Wider version, not a uniformly scaled 6-inch block |
| Stone-dust 6 inch | 450 × 150 × 225 | 2 | Hollow geometry, darker fine-grain concrete |
| Stone-dust 9 inch | 450 × 225 × 225 | 2 | Wider hollow geometry, darker fine-grain concrete |
| Lebanese 6 inch | 400 × 150 × 200 | 9 | Supplied staggered openings, including small end openings |
| Lebanese 9 inch | 400 × 225 × 200 | 13 | Supplied 4 / 5 / 4 opening arrangement |
| Interlock 60 mm | 200 × 100 × 60 | 0 | Supplied grooved rectangle and top channel |
| Interlock 80 mm | 200 × 100 × 80 | 0 | Same current mould footprint with greater thickness |
| Paver 60 mm | 200 × 200 × 60 | 0 | One square slab with shallow cross joint |
| Paver 80 mm | 200 × 200 × 80 | 0 | Same slab footprint with greater thickness |

The original hollow source already has equal 450 × 150 mm outer top/bottom extents. Do not introduce a compensating taper just because an angled image looks narrower. All products are checked from their actual mesh coordinates; report top/bottom extents rather than relying on a beauty render.

## What to request for each new interlock design

1. A unique product/design name and ID. Give a new mould its own ID rather than replacing the existing grooved rectangle.
2. Confirmed length, width, every offered thickness, and dimensional units. The current 200 × 100 mm footprint does **not** automatically apply to another mould.
3. A top outline drawing or measured CAD/Blender mesh, with recesses, grooves, spacing lugs, chamfers, corner radii and any intentional taper specified.
4. Top, side, end and bottom references, including a ruler or dimension drawing where possible. Identify what is visible and what remains unknown.
5. Original high-resolution surface references or original material maps, colour/finish variants, and whether top and side finishes differ.
6. Client confirmation of any geometry approximations. A single angled PNG cannot determine hidden faces, exact depths or measured roughness.

Do not generate a generic zigzag interlock, infer extra holes, stretch an existing block into a new mould, or invent strength/weight/compliance claims. New outline geometry must come from the new product evidence. Use `docs/new-interlock.template.json` as the intake/property record; null values must be supplied, not silently defaulted.

## Geometry settings

- Model in metres: Blender **X = length, Y = width, Z = height**. The website's glTF convention is X = length, Y = height, Z = width after +Y-up conversion.
- Preserve the source mesh vertices, dimensions, opening counts and grooves. Remove the animation parent from a working copy while retaining its world transform at frame 1.
- Use planar face shading for the source planar geometry. Apply a small bevel modifier of **at most 0.0006 m (0.6 mm)**; keep a smaller source bevel smaller. Do not scale bevels with object size or round away mould detail.
- Keep the footprint in physical units. Do not normalise all products to an identical bounding cube.
- Validate manifold edges and expected Euler characteristic `2 - 2 × through-cores` for these existing connected products. New disconnected or differently structured products need an appropriate topology check; do not force this formula blindly.
- Check dimensions against supplied values to 0.01 mm computational tolerance. This verifies the asset matches the record; it does not establish manufacturing tolerances.

## PNG-derived material settings

The method uses real supplied surface pixels, not an AI-generated replacement texture.

1. Choose clean visible top/side patches, avoiding background transparency, opening interiors, edge shadows, grooves and labels. Store the original file hash and patch coordinates.
2. Rectify perspective with quadrilateral projection. Coordinates in the recipe are normalised, ordered **upper-left, lower-left, lower-right, upper-right**.
3. Reduce broad lighting variation using a 24 px Gaussian-blurred field, then normalise to the recorded family colour. This reduces baked-in illumination; it cannot fully recover an unlit material from one image.
4. Use mirrored tile boundaries as in the approved sample. Some symmetry/repetition can remain visible close up; improve patch coverage when better references arrive.
5. Assign separate top and side materials. Top faces use local normal **Z > 0.9**. Shared family materials keep finish consistent between sizes; the geometry remains different.
6. Side faces use physical coordinates X/Z or Y/Z according to their normal; top faces use X/Y. Tile dimensions are recorded in metres per family. Explicitly set the new UV layer as both active and active for rendering.
7. Base colour uses **sRGB**. Estimated height and roughness images use **Non-Color**.
8. Metallic = **0**; Specular IOR Level = **0.22**; bump strength = **0.28**; bump distance = **0.00055 m**. Roughness estimate is `clamp(0.88 + (1 - luminance) × 0.08, 0, 1)`.
9. Pack all six derived texture images into each `.blend`; keep standalone maps and provenance alongside it.

The colour maps preserve image detail, but height and roughness are estimates, not physically recovered PBR maps. Stone-dust references are only 301 × 287 / 341 × 280 px: enlarging them does not create extra detail. Its top/side study shares the usable aggregate patch. Lebanese top and side use different supplied images to obtain clean exposed aggregate and smoother side texture. Pavers retain their distinct stone-like top finish. No family is indiscriminately painted with the hollow-block material.

## Consistent review and native render settings

- Cycles CPU, 16 samples with denoising, AgX / Medium High Contrast, exposure 0.
- Neutral world colour `(0.75, 0.75, 0.75)`, strength **0.25**.
- Disk area lights: key **12 W**, size **0.65 m**; fill **3 W**, size **0.6 m**; rim **7 W**, size **0.55 m**. Positions are in the build script.
- Render **1024 × 1024 RGBA PNG**, transparent film, no studio floor in customer-facing cutouts.
- Shared orthographic camera scale **0.66 m**, direction `(-0.62, -0.88, +0.5375)` relative to product mid-height. This preserves relative physical scale, so paving units appear smaller than wall blocks.
- Each `.blend` includes named Angle, Front, End and Top orthographic cameras. Use these for additional geometry reviews; perspective convergence should not be mistaken for a mesh taper.
- Native reusable silhouette components remain 800 × 800, with the entire transparent render fitted without distortion. Preserve existing product controls, layout, prototype links and light/dark styles.

## Reproduction

Run from the project root with Python containing Pillow/NumPy and the installed Blender executable:

```powershell
python scripts/prepare_product_library_textures.py
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --python scripts/build_product_library.py
```

The build resumes completed products when the source hash and product-specific recipe hash match. A changed family recipe only requires that family's products to be rebuilt. Keep extraction provenance, source/mesh hashes and validation records with the deliverables.

For a future website integration, export a mesh-only GLB in metres with +Y up, UVs, normals and tangents, no individual rotation tracks/cameras/lights/floor. Bake a tangent-space normal map from the Blender bump shader; do not assume a Blender Bump node exports directly to glTF. Pack appropriate roughness data, retain physical scale, and verify the resulting GLB. Update the actual GLB ring still, range fallback renders and native design together when production replacement is requested. Browser checks remain deferred in the current design session.

## Native design replacement

Discover the live FigCraft control port from its running process, inspect the active Norstar document, then run `python scripts/sync_product_library_figcraft.py --port <discovered-port>`. The current live component map is saved in `docs/figcraft-product-map.json`; IDs can change and are checked against names/types. The script saves a backup, updates the ten reusable transparent-product components, rebuilds only the generated internal property cards, fits inherited images to their actual instance sizes, preserves customer layout/prototype IDs, and exports four homepages, four rings and forty product states. Native image hashes are checked against the actual Blender renders. The instance fitting step matters: newly inserted children initially inherit the 800 px master size even inside smaller existing instances.

## Website integration — 18 October 2026

The V2 website set is complete. `scripts/export_product_library.py` bakes an independent UV atlas with 1024 px colour, tangent-normal and roughness maps. Source image nodes explicitly keep the physical UV map during baking; exported texture coordinates use the bake atlas. Each mesh-only GLB embeds three images, excludes animation/cameras/lights and preserves metre scale with +Y up. `scripts/install_product_library_web.py` validates the complete staged set, backs up the old production assets and installs all ten together. Range images point to `/product-renders/<id>.png`, preserving supplied originals. `node scripts/capture_ring_fallback.mjs` uses a hidden real GLB renderer only to generate the matching still; it does not run the browser test suites. `npm run verify:assets` and `node scripts/verify_product_library_web.mjs` check the resulting files, including actual GLB dimensions and axis conversion. Check/build pass; browser suites remain deferred. No deployment was performed.

## 9-inch Lebanese reference correction — 18 October 2026

The user flagged the 9-inch Lebanese against `lebanese-block-9.png`. The former source had generic smooth oval cuts and the common low camera angle made them read as shallow holes. This product now uses thirteen traced, tapered/rounded mouth silhouettes in the same 4 / 5 / 4 arrangement, with the small end cores and central end groove. Overall dimensions remain 400 × 225 × 200 mm; the other nine approved models are reused unchanged. The original supplied source is preserved; the corrected working geometry source is `artifacts/product-library-v2/corrected-sources/lebanese-9inch.blend`.

Reproduction: `scripts/trace_lebanese_9inch_reference.py` projectively rectifies the photographed top plane, thresholds/smooths thirteen opening regions and records convex smoothed profiles in `artifacts/model-review/lebanese-9inch-correction/traced-profiles.json`. `scripts/correct_lebanese_9inch.py` extrudes these profiles as actual bores and checks manifold topology, Euler −24 and all thirteen through-rays. Recipe: this product’s `geometry_recipe` in `docs/product-library-v2.json`. These contours follow visible image boundaries and remain visual estimates affected by the photo, not measured factory tooling. Unseen internal taper is not inferred.

The product-specific preview is higher and end-facing, matching the reference more closely. The website range uses the equivalent camera direction and a 0.76 camera zoom only for this product, restoring the existing view for other selections. Meet’s camera, shared parent rotation and all controls remain unchanged. The 9-inch top texture uses deterministic periodic patch quilting from the supplied top surface (seed 42018, 48 px patches, 24 px stride, 1024 px output), removing the obvious narrow-strip repetition; it does not generate a substitute product. Other family finishes are unchanged. Cavity occlusion is kept separate from unlit base colour and packed into the red channel of the roughness/metallic texture for glTF; there are still three embedded maps.

Updated working model, collection gallery, native product master and inherited layouts, web GLB, range fallback and actual-ring still are kept in sync. Evidence and side-by-side comparison are in `artifacts/model-review/lebanese-9inch-correction/`. Source/build, GLB and saved native structure checks cover this correction; browser test suites remain deferred, with hidden rendering used only for the required ring still.
