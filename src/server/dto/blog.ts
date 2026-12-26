import { z } from "zod";

export const slugify = (text: string) =>
  text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 120).replace(/^-+|-+$/g, "");

export const MEDIA_URL = "https://media.norstarbf.com/";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Type from the file's first bytes; the browser's claim is not trusted. */
export function imageType(b: Uint8Array) {
  const at = (offset: number, ...bytes: number[]) => bytes.every((v, i) => b[offset + i] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", type: "image/webp" };
  return null;
}

/** Every link in the document must use a safe scheme. */
function safeLinks(node: unknown, depth = 0): boolean {
  if (!node || typeof node !== "object") return true;
  if (depth > 40) return false;
  const n = node as { type?: unknown; attrs?: { href?: unknown }; content?: unknown; marks?: unknown };
  if (n.type === "link" && !/^(https?:\/\/|mailto:|\/(?!\/))/i.test(String(n.attrs?.href))) return false;
  if (n.type === "image" && !String((n.attrs as { src?: unknown } | undefined)?.src).startsWith(MEDIA_URL)) return false;
  return [n.content, n.marks].every((list) => !Array.isArray(list) || list.every((c) => safeLinks(c, depth + 1)));
}

const content = z.looseObject({ type: z.literal("doc") })
  .refine(safeLinks, "content has an unsafe link or image, or is nested too deeply")
  .refine((doc) => JSON.stringify(doc).length <= 500_000, "content is too large");

export const blogInput = z.strictObject({
  title: z.string().trim().min(1).max(160),
  slug: z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  excerpt: z.string().trim().max(400),
  content,
  category: z.string().trim().max(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  author: z.string().trim().min(1).max(100),
  featuredImage: z.string().max(300).refine((v) => !v || v.startsWith(MEDIA_URL), "unknown image address"),
  featuredImageAlt: z.string().trim().max(200),
  seoTitle: z.string().trim().max(70),
  seoDescription: z.string().trim().max(170),
  status: z.enum(["draft", "published", "archived"]),
});
export const blogUpdate = blogInput.extend({ version: z.int().positive() });
export const blogQuery = z.object({
  q: z.string().max(100).default(""),
  status: z.enum(["", "draft", "published", "archived"]).catch(""),
  page: z.coerce.number().int().min(1).catch(1),
});
