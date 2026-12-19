import { z } from "zod";

export const statusFilterSchema = z.enum(["active", "all", "inactive"]).default("active");

export const listQuerySchema = z.object({
  status: statusFilterSchema,
}).passthrough();

export const productsQuerySchema = z.object({
  status: statusFilterSchema,
  category: z.string().optional(),
  grade: z.string().optional(),
  size: z.coerce.number().int().positive().optional(),
}).passthrough();

export const changesQuerySchema = z.object({
  since: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(500).default(100),
}).passthrough();
