// Product catalogue. Geometry source of truth: the owner's "block catalogue.html"
// (ported in src/scripts/catalogue/geometry.ts). Only nominal sizes the owner has
// supplied are shown; no strength, weight or performance claims.

// `enabled: false` temporarily mutes a category in the UI. Flip it back to true to unmute.
export const categories = [
  { id: "hollow", label: "Hollow and Porous Blocks", blurb: "Hollow blocks in three grades, and porous blocks, in 9-inch and 6-inch widths.", enabled: true },
  { id: "interlocking", label: "Interlocking", blurb: "Interlock blocks and interlocking pavers, in a choice of colours.", enabled: false },
  { id: "pavers", label: "Pavers", blurb: "Large square slabs with a split-face finish.", enabled: false },
] as const;

export type CategoryId = (typeof categories)[number]["id"];

export const liveCategories = categories.filter((c) => c.enabled);

// The Hollow / Porous toggle. Each group belongs to a category.
export const groups = [
  { id: "hollow", label: "Hollow", category: "hollow" },
  { id: "porous", label: "Porous", category: "hollow" },
  { id: "interlocking", label: "Interlocking", category: "interlocking" },
  { id: "pavers", label: "Pavers", category: "pavers" },
] as const;

export type GroupId = (typeof groups)[number]["id"];

export const liveGroups = groups.filter((g) => liveCategories.some((c) => c.id === g.category));

// `family` groups products for the enquiry form (ids kept stable for the API).
export const families = [
  { id: "stone-dust", label: "Industrial grade hollow blocks" },
  { id: "plus-grade", label: "Plus grade hollow blocks" },
  { id: "hollow", label: "Standard grade hollow blocks" },
  { id: "Porous", label: "Porous blocks" },
  { id: "interlock", label: "Interlocking" },
  { id: "paver", label: "Square pavers" },
] as const;

export type ModelType =
  | "concrete" | "stone" | "lebanese"
  | "iblock" | "ishape" | "zigzag" | "hexagon" | "bowtie" | "rect" | "cross"
  | "quad";

export interface ProductDef {
  id: string;
  type: ModelType;
  category: string;
  group: string;
  /** Sizes of the same grade are siblings (9 inch / 6 inch). */
  grade: string;
  /** Display order inside a group (lower first). */
  order: number;
  family: string;
  name: string;
  size?: "9 inch" | "6 inch";
  form: string;
  colour?: string;
  /** Preview tint for grades that reuse another grade's geometry. */
  tone?: string;
  /** Database dimensions; the size-derived values remain the legacy fallback. */
  dimensions?: Dims;
  /** Site asset and accessible fallback text supplied by the catalogue. */
  image?: string;
  alt?: string;
  /** Effective database status; omitted in the committed static fallback. */
  enabled?: boolean;
}

export const products = [
  // Hollow: Industrial, Plus, Standard
  { id: "stone-dust-9inch", type: "concrete", category: "hollow", group: "hollow", grade: "industrial", order: 10, family: "stone-dust", name: "Industrial Grade Block", size: "9 inch", form: "Norstar's premium, durable masonry unit made from cement, water, and finely crushed quarry granite (stone dust) instead of traditional sand.", tone: "#494848" },
{ id: "stone-dust-6inch", type: "concrete", category: "hollow", group: "hollow", grade: "industrial", order: 10, family: "stone-dust", name: "Industrial Grade Block", size: "6 inch", form: "Norstar's premium, durable masonry unit made from cement, water, and finely crushed quarry granite (stone dust) instead of traditional sand.", tone: "#494848" },
{ id: "plus-9inch", type: "concrete", category: "hollow", group: "hollow", grade: "plus", order: 20, family: "plus-grade", name: "Plus Grade Block", size: "9 inch", form: "Norstar's strong, dense building block made from a mixture of cement, water, and finely crushed quarry stone dust. It offers greater durability and better water resistance than standard sand blocks, making it ideal for foundations, load-bearing walls, and fences.", tone: "#706e6e" },
{ id: "plus-6inch", type: "concrete", category: "hollow", group: "hollow", grade: "plus", order: 20, family: "plus-grade", name: "Plus Grade Block", size: "6 inch", form: "Norstar's strong, dense building block made from a mixture of cement, water, and finely crushed quarry stone dust. It offers greater durability and better water resistance than standard sand blocks, making it ideal for foundations, load-bearing walls, and fences.", tone: "#706e6e" },
{ id: "hollow-9inch", type: "concrete", category: "hollow", group: "hollow", grade: "standard", order: 30, family: "hollow", name: "Standard Grade Block", size: "9 inch", form: "Our 9-inch Block is a heavy-duty structural masonry unit made from cement, water, and sharp sand. Built for strength and stability, it is the standard choice for foundations, exterior load-bearing walls, multi-story buildings, and perimeter fences." },
  { id: "hollow-6inch", type: "concrete", category: "hollow", group: "hollow", grade: "standard", order: 30, family: "hollow", name: "Standard Grade Block", size: "6 inch", form: "Our 6-inch Block is a lightweight, cost-effective masonry unit made from cement, water, and sharp sand. It is primarily used for non-load-bearing walls, interior room partitions, and low-rise fencing where heavy structural support is not required" },

  // Porous (unchanged)
  { id: "lebanese-9inch", type: "lebanese", category: "hollow", group: "porous", grade: "porous", order: 40, family: "Porous", name: "Porous block", size: "9 inch", form: "Norstar's multi-hollow building block for interior, exterior, load-bearing, and partition walls. Unlike standard sandcrete blocks, its multi-hollow design aids thermal insulation and reduces weight while maintaining structural strength." },
  { id: "lebanese-6inch", type: "lebanese", category: "hollow", group: "porous", grade: "porous", order: 40, family: "Porous", name: "Porous block", size: "6 inch", form: "Norstar's multi-hollow building block for interior, exterior, load-bearing, and partition walls. Unlike standard sandcrete blocks, its multi-hollow design aids thermal insulation and reduces weight while maintaining structural strength." },

  // Muted for now (category.enabled = false)
  { id: "interlock-block", type: "iblock", category: "interlocking", group: "interlocking", grade: "interlock", order: 90, family: "interlock", name: "Interlock block", form: "Solid block with two grooves on each end and a channel along the top.", colour: "#555a5f" },
  { id: "ishape-paver", type: "ishape", category: "interlocking", group: "interlocking", grade: "interlock", order: 91, family: "interlock", name: "I-shape paver", form: "Interlocking paver with an I-shaped outline and rounded edges.", colour: "#a3a3a3" },
  { id: "zigzag-paver", type: "zigzag", category: "interlocking", group: "interlocking", grade: "interlock", order: 92, family: "interlock", name: "Zigzag paver", form: "Interlocking paver with a stepped zigzag outline.", colour: "#a3a3a3" },
  { id: "hexagon-paver", type: "hexagon", category: "interlocking", group: "interlocking", grade: "interlock", order: 93, family: "interlock", name: "Hexagon paver", form: "Six-sided interlocking paver.", colour: "#a3a3a3" },
  { id: "bowtie-paver", type: "bowtie", category: "interlocking", group: "interlocking", grade: "interlock", order: 94, family: "interlock", name: "Bow-tie paver", form: "Interlocking paver with a waisted bow-tie outline.", colour: "#a3a3a3" },
  { id: "rectangular-paver", type: "rect", category: "interlocking", group: "interlocking", grade: "interlock", order: 95, family: "interlock", name: "Rectangular paver", form: "Plain rectangular paver with rounded edges.", colour: "#a3a3a3" },
  { id: "cross-paver", type: "cross", category: "interlocking", group: "interlocking", grade: "interlock", order: 96, family: "interlock", name: "Cross paver", form: "Interlocking paver with a cross-shaped outline.", colour: "#a3a3a3" },
  { id: "square-paver", type: "quad", category: "pavers", group: "pavers", grade: "paver", order: 97, family: "paver", name: "Square paver", form: "Large square slab with four split-face tiles divided by a cross joint.", colour: "#8d9196" },
] as const satisfies readonly ProductDef[];

export type Product = ProductDef;
export type ProductId = string;
// What the UI offers: products in enabled categories, and families that still have one.
// (`products` and `families` keep every entry so existing ids keep validating server-side.)
export const isLive = (p: Product, enabledCategories: readonly { id: string }[] = liveCategories) =>
  p.enabled !== false && enabledCategories.some((c) => c.id === p.category);
export const liveFamilies = families.filter((f) => products.some((p) => p.family === f.id && isLive(p)));

// One tile per grade/model in a group (sizes are chosen separately), in display order.
export const tilesFor = (
  group: string,
  source: readonly Product[] = products,
  enabledCategories: readonly { id: string }[] = liveCategories,
): Product[] =>
  source
    .filter((p) => p.group === group && isLive(p, enabledCategories) && (!p.size || p.size === "9 inch"))
    .sort((a, b) => a.order - b.order);

export const firstOfGroup = (
  group: string,
  source: readonly Product[] = products,
  enabledCategories: readonly { id: string }[] = liveCategories,
): Product => tilesFor(group, source, enabledCategories)[0];
export const firstOfCategory = (
  category: string,
  source: readonly Product[] = products,
  enabledCategories: readonly { id: string }[] = liveCategories,
  enabledGroups: readonly { id: string; category: string }[] = liveGroups,
): Product => tilesFor(enabledGroups.find((g) => g.category === category)!.id, source, enabledCategories)[0];

export const labelOf = (p: Product) => (p.size ? `${p.size.replace(" ", "-")} ${p.name.toLowerCase()}` : p.name);
export type Dims = { l: number; w: number; h: number };

/** Nominal dimensions the owner supplied (L × W × H, mm): 450 × 225 × 225 (9 inch), 450 × 150 × 225 (6 inch). */
export const dimsParts = (p: Product): Dims | undefined =>
  p.dimensions ?? (p.size ? (p.size === "9 inch" ? { l: 450, w: 225, h: 225 } : { l: 450, w: 150, h: 225 }) : undefined);

export const dims = (p: Product) => {
  const m = dimsParts(p);
  return m ? `${m.l}mm x ${m.w}mm x ${m.h}mm` : undefined;
};

export const colours = [
  { hex: "#a3a3a3", name: "Natural grey" },
  { hex: "#555a5f", name: "Charcoal" },
  { hex: "#b5523b", name: "Brick red" },
  { hex: "#c9783d", name: "Terracotta" },
  { hex: "#d9c58e", name: "Sand" },
  { hex: "#6f8f5e", name: "Moss green" },
  { hex: "#5b7fa6", name: "Slate blue" },
  { hex: "#7a5a44", name: "Earth brown" },
] as const;

const defaultNames: Record<string, string> = { "#8d9196": "Split-face grey" };
export const colourName = (hex: string, palette: readonly { hex: string; name: string }[] = colours) =>
  palette.find((c) => c.hex === hex.toLowerCase())?.name ?? defaultNames[hex.toLowerCase()] ?? `Custom ${hex.toUpperCase()}`;