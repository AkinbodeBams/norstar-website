// "Strength and standards": editorial copy after the range (formerly floating-block beats).
// Copy is drawn from the CAC Register guide "Requirements for Block Making Business in
// Nigeria" (SON/NIS, compressive strength, materials, compaction, 7–14 day curing, checks).
// DRAFT: these describe Norstar's process and conformance. The owner must confirm each
// line before launch; no test figures are given until the owner supplies real results.
import type { ProductId } from "../data/products";

/** `image` N: public/media/standards/standard-N-{1600,900}.webp (scripts/prepare-standards-images.mjs).
 *  `video`: a looping clip at standard-N-{1280,720}.mp4, with the picture as its poster.
 *  `alt` describes the picture now in place: update it when a picture is replaced. */
export interface Proof { product: ProductId; title: string; body: string; image: number; video?: boolean; alt: string }

export const PROOFS: Proof[] = [
  {
    product: "hollow-9inch",
    title: "Made to the standard.",
    body: "Our blocks are made to the Nigerian Industrial Standard (NIS) for concrete blocks, the benchmark the Standards Organisation of Nigeria (SON) inspects and tests against.",
    image: 1,
    alt: "A 9-inch hollow concrete block lying on an inspection table beside a vernier caliper and a tape measure, the block machine behind.",
  },
  {
    product: "stone-dust-9inch",
    title: "Strength you can test.",
    body: "Compressive strength is the figure the standard sets a minimum for. Batches are tested at accredited laboratories, and we aim above the minimum, not at it.",
    image: 2,
    alt: "A hollow concrete block between the platens of a compression testing machine, fine cracks running down its face.",
  },
  {
    product: "lebanese-9inch",
    title: "Every batch starts with measured materials.",
    body: "Ordinary Portland cement, sharp sand free of clay, silt and organic matter, and clean water, proportioned on scales for every batch.",
    image: 3,
    video: true,
    alt: "The pan mixer turning a batch of sand and cement.",
  },
  {
    product: "interlock-block",
    title: "Vibrated and compacted.",
    body: "Each block is pressed and vibrated in the mould, so the mix fills every corner and every block leaves the machine the same.",
    image: 4,
    alt: "The block machine pressing a fresh row of hollow blocks onto a wooden pallet.",
  },
  {
    product: "hexagon-paver",
    title: "Matured, not rushed.",
    body: "Fresh blocks rest shaded and moist for 7 to 14 days, watered at least twice a day, so the cement hydrates fully and the strength develops.",
    image: 5,
    alt: "Rows of fresh hollow blocks in the yard being watered by an overhead sprinkler, the block machine behind.",
  },
  {
    product: "square-paver",
    title: "Checked before it leaves.",
    body: "Every load is inspected for cracks, uneven faces and true dimensions, to nominal widths of 225 mm for 9‑inch and 150 mm for 6‑inch blocks.",
    image: 6,
    alt: "A worker in a hard hat and hi-vis vest checking a strapped pallet of hollow blocks, a loaded truck behind.",
  },
];
