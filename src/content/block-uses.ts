// General applications, researched 20 October 2026. See docs/BLOCK_USE_RESEARCH.md.
// These are not structural ratings or installation specifications for Norstar products.
// Keep the first hollow block: its framing continues directly from the story.
import type { ProductId } from "../data/products";

export const USE_CASES: { product: ProductId; title: string; body: string }[] = [
  {
    product: "hollow-9inch",
    title: "Walls for your next build.",
    body: "Concrete hollow blocks go into homes, shops and other buildings, for the outside walls and the rooms inside. Use the width your building plans specify.",
  },
  {
    product: "stone-dust-9inch",
    title: "A boundary around your space.",
    body: "Enclosing a compound or dividing a site? Stone-dust hollow blocks work for boundary walls as well as building walls. Your plans set out the wall details.",
  },
  {
    product: "lebanese-9inch",
    title: "Rooms within a bigger frame.",
    body: "Lebanese hollow blocks are walling blocks for partitions and for filling the spaces between concrete columns. They can be laid as single- or double-leaf walls, whichever the building’s design calls for.",
  },
  {
    product: "hexagon-paver",
    title: "Paths through your compound.",
    body: "Hexagon pavers suit walkways, courtyards and outdoor seating. Laid together, the six-sided shapes make a honeycomb pattern.",
  },
  {
    product: "square-paver",
    title: "A place to sit outside.",
    body: "Square pavers work for a patio, a garden path or a seating area. They’re simple to lay out, and the split-face finish gives the surface some texture.",
  },
];
