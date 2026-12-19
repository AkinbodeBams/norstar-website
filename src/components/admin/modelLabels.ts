/** Client-safe labels for registered 3D model keys (src/knowledge/model-registry.ts).
 * Used by admin pages (select options) and the admin client script. */
export const MODEL_LABELS: Record<string, string> = {
  concrete: "Concrete block",
  stone: "Stone block",
  lebanese: "Porous block",
  iblock: "Interlock block",
  ishape: "I-shape paver",
  zigzag: "Zigzag paver",
  hexagon: "Hexagon paver",
  bowtie: "Bow-tie paver",
  rect: "Rectangular paver",
  cross: "Cross paver",
  quad: "Quad tile slab",
};

export const MODEL_KEYS = Object.keys(MODEL_LABELS);

export const modelLabel = (key: string): string => MODEL_LABELS[key] ?? key;
