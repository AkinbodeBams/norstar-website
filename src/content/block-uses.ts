// General applications, researched 20 October 2026. See docs/BLOCK_USE_RESEARCH.md.
// These are not structural ratings or installation specifications for Norstar products.
// Keep the first hollow block: its framing continues directly from the story.
import type { ProductId } from "../data/products";

export const USE_CASES: { product: ProductId; title: string; body: string }[] = [
  {
    product: "hollow-9inch",
    title: "Walls for your next build.",
    body: "From the outside walls to the rooms inside, concrete hollow blocks are used throughout homes, shops and other buildings. Choose the width specified in your building plans.",
  },
  {
    product: "stone-dust-9inch",
    title: "A boundary around your space.",
    body: "Enclosing a compound or dividing a site? Stone-dust hollow blocks can be used for boundary walls and building walls, with the wall details set out in your plans.",
  },
  {
    product: "lebanese-9inch",
    title: "Rooms within a bigger frame.",
    body: "Lebanese hollow blocks are walling blocks for partitions and for filling the spaces between concrete columns. They can form single- or double-leaf walls, as specified for the building.",
  },
  {
    product: "hexagon-paver",
    title: "Paths through your compound.",
    body: "Use hexagon pavers for walkways, courtyards and outdoor seating areas. Their six-sided shape creates a repeating pattern across the paving.",
  },
  {
    product: "square-paver",
    title: "A place to sit outside.",
    body: "Lay out a patio, garden path or seating area with square pavers. The split-face finish adds texture, while the square shape keeps the layout simple.",
  },
];
