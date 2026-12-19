import { z } from "zod";

/** 3D models the public site can render. New products must use one of these
 * keys and must have an image under /catalogue before the website shows them. */
export const MODEL_KEYS = [
  "concrete",
  "stone",
  "lebanese",
  "iblock",
  "ishape",
  "zigzag",
  "hexagon",
  "bowtie",
  "rect",
  "cross",
  "quad",
] as const;

export type ModelKey = (typeof MODEL_KEYS)[number];

export const modelKeySchema = z.enum(MODEL_KEYS);

export const isModelKey = (value: unknown): value is ModelKey =>
  typeof value === "string" && (MODEL_KEYS as readonly string[]).includes(value);
