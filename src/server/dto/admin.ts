import { z } from "zod";
import { modelKeySchema } from "../../knowledge/model-registry";

export const codeSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "code must be a lowercase slug like industrial-9inch");

const hexSchema = z.string().regex(/^#[0-9a-f]{6}$/);
const imagePathSchema = z.string().min(1).max(500).regex(/^\//, "imagePath must be a site-relative path like /catalogue/block.webp");

const shared = {
  name: z.string().min(1).max(200),
  sortOrder: z.number().int().optional(),
  status: z.enum(["active", "inactive"]).optional(),
};

export const createCategorySchema = z
  .object({ code: codeSchema, ...shared, description: z.string().max(2_000).optional(), parentId: z.uuid().nullable().optional() })
  .strict();

export const patchCategorySchema = z
  .object({
    version: z.number().int().positive(),
    name: shared.name.optional(),
    description: z.string().max(2_000).optional(),
    parentId: z.uuid().nullable().optional(),
    sortOrder: shared.sortOrder,
    status: shared.status,
  })
  .strict();

export const createGradeSchema = z
  .object({ code: codeSchema, ...shared, categoryId: z.uuid() })
  .strict();

export const patchGradeSchema = z
  .object({
    version: z.number().int().positive(),
    name: shared.name.optional(),
    categoryId: z.uuid().optional(),
    sortOrder: shared.sortOrder,
    status: shared.status,
  })
  .strict();

const productProfileFields = {
  sizeInches: z.number().int().positive().nullable().optional(),
  lengthMm: z.number().int().positive().nullable().optional(),
  widthMm: z.number().int().positive().nullable().optional(),
  heightMm: z.number().int().positive().nullable().optional(),
  defaultColourHex: hexSchema.nullable().optional(),
  toneHex: hexSchema.nullable().optional(),
  imagePath: imagePathSchema.optional(),
  imageAlt: z.string().min(1).max(300).optional(),
};

// Products never carry a `name`: the display name is computed from
// nameOverride or `{grade name} Block` (a `.strict()` schema rejects it).
export const createProductSchema = z
  .object({
    code: codeSchema,
    categoryId: z.uuid(),
    gradeId: z.uuid().nullable().optional(),
    nameOverride: z.string().min(1).max(200).nullable().optional(),
    description: z.string().max(4_000).optional(),
    ...productProfileFields,
    modelKey: modelKeySchema,
    imagePath: imagePathSchema,
    imageAlt: z.string().min(1).max(300),
    sortOrder: z.number().int().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .strict();

export const patchProductSchema = z
  .object({
    version: z.number().int().positive(),
    categoryId: z.uuid().optional(),
    gradeId: z.uuid().nullable().optional(),
    nameOverride: z.string().min(1).max(200).nullable().optional(),
    description: z.string().max(4_000).optional(),
    ...productProfileFields,
    modelKey: modelKeySchema.optional(),
    sortOrder: z.number().int().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .strict();

export const createColourSchema = z
  .object({ code: codeSchema, ...shared, hex: hexSchema })
  .strict();

export const patchColourSchema = z
  .object({
    version: z.number().int().positive(),
    name: shared.name.optional(),
    hex: hexSchema.optional(),
    sortOrder: shared.sortOrder,
    status: shared.status,
  })
  .strict();

export const adminCreateSchemas = {
  category: createCategorySchema,
  grade: createGradeSchema,
  product: createProductSchema,
  colour: createColourSchema,
} as const;

export const adminPatchSchemas = {
  category: patchCategorySchema,
  grade: patchGradeSchema,
  product: patchProductSchema,
  colour: patchColourSchema,
} as const;

export type AdminEntityType = keyof typeof adminCreateSchemas;
