// Product catalogue. Geometry source of truth: the owner's "block catalogue.html"
// (ported in src/scripts/catalogue/geometry.ts). Only nominal sizes the owner has
// supplied are shown; no strength, weight or performance claims.

export const categories = [
  { id: "hollow", label: "Hollow blocks", blurb: "Walling blocks in 9-inch and 6-inch widths." },
  { id: "interlocking", label: "Interlocking", blurb: "Interlock blocks and interlocking pavers, in a choice of colours." },
  { id: "pavers", label: "Pavers", blurb: "Large square slabs with a split-face finish." },
] as const;

export type CategoryId = (typeof categories)[number]["id"];

// `family` groups products for the enquiry form (ids kept stable for the API).
export const families = [
  { id: "hollow", label: "Hollow blocks" },
  { id: "stone-dust", label: "Stone-dust blocks" },
  { id: "lebanese", label: "Lebanese blocks" },
  { id: "interlock", label: "Interlocking blocks and pavers" },
  { id: "paver", label: "Square pavers" },
] as const;

export type ModelType =
  | "concrete" | "stone" | "lebanese"
  | "iblock" | "ishape" | "zigzag" | "hexagon" | "bowtie" | "rect" | "cross"
  | "quad";

interface ProductDef {
  id: string;
  type: ModelType;
  category: CategoryId;
  family: (typeof families)[number]["id"];
  name: string;
  size?: "9 inch" | "6 inch";
  form: string;
  colour?: string;
}

export const products = [
  { id: "hollow-9inch", type: "concrete", category: "hollow", family: "hollow", name: "Concrete hollow block", size: "9 inch", form: "Light speckled concrete. Two cores, with two rounded grooves on each end." },
  { id: "hollow-6inch", type: "concrete", category: "hollow", family: "hollow", name: "Concrete hollow block", size: "6 inch", form: "Light speckled concrete. Two cores, with two rounded grooves on each end." },
  { id: "stone-dust-9inch", type: "stone", category: "hollow", family: "stone-dust", name: "Stone-dust hollow block", size: "9 inch", form: "Darker, fine-grained stone-dust concrete. Two cores and plain ends." },
  { id: "stone-dust-6inch", type: "stone", category: "hollow", family: "stone-dust", name: "Stone-dust hollow block", size: "6 inch", form: "Darker, fine-grained stone-dust concrete. Two cores and plain ends." },
  { id: "lebanese-9inch", type: "lebanese", category: "hollow", family: "lebanese", name: "Lebanese hollow block", size: "9 inch", form: "Thirteen leaf-shaped cores in three staggered rows, with a centre notch on each end." },
  { id: "lebanese-6inch", type: "lebanese", category: "hollow", family: "lebanese", name: "Lebanese hollow block", size: "6 inch", form: "Nine leaf-shaped cores in two staggered rows, with a centre notch on each end." },
  { id: "interlock-block", type: "iblock", category: "interlocking", family: "interlock", name: "Interlock block", form: "Solid block with two grooves on each end and a channel along the top.", colour: "#555a5f" },
  { id: "ishape-paver", type: "ishape", category: "interlocking", family: "interlock", name: "I-shape paver", form: "Interlocking paver with an I-shaped outline and rounded edges.", colour: "#a3a3a3" },
  { id: "zigzag-paver", type: "zigzag", category: "interlocking", family: "interlock", name: "Zigzag paver", form: "Interlocking paver with a stepped zigzag outline.", colour: "#a3a3a3" },
  { id: "hexagon-paver", type: "hexagon", category: "interlocking", family: "interlock", name: "Hexagon paver", form: "Six-sided interlocking paver.", colour: "#a3a3a3" },
  { id: "bowtie-paver", type: "bowtie", category: "interlocking", family: "interlock", name: "Bow-tie paver", form: "Interlocking paver with a waisted bow-tie outline.", colour: "#a3a3a3" },
  { id: "rectangular-paver", type: "rect", category: "interlocking", family: "interlock", name: "Rectangular paver", form: "Plain rectangular paver with rounded edges.", colour: "#a3a3a3" },
  { id: "cross-paver", type: "cross", category: "interlocking", family: "interlock", name: "Cross paver", form: "Interlocking paver with a cross-shaped outline.", colour: "#a3a3a3" },
  { id: "square-paver", type: "quad", category: "pavers", family: "paver", name: "Square paver", form: "Large square slab with four split-face tiles divided by a cross joint.", colour: "#8d9196" },
] as const satisfies readonly ProductDef[];

export type Product = (typeof products)[number];
export type ProductId = Product["id"];

export const labelOf = (p: Product) => ("size" in p ? `${p.size.replace(" ", "-")} ${p.name.toLowerCase()}` : p.name);
export const widthMm = (p: Product) => ("size" in p ? (p.size === "9 inch" ? 225 : 150) : undefined);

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
export const colourName = (hex: string) =>
  colours.find((c) => c.hex === hex.toLowerCase())?.name ?? defaultNames[hex.toLowerCase()] ?? `Custom ${hex.toUpperCase()}`;
