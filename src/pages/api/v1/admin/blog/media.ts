import type { APIRoute } from "astro";
import { getDatabase } from "../../../../../server/db/client";
import { blogMedia } from "../../../../../server/db/schema";
import { imageType, MAX_IMAGE_BYTES, MEDIA_URL } from "../../../../../server/dto/blog";
import { ValidationError } from "../../../../../server/errors";
import { jsonResponse } from "../../../../../server/lib/http";
import type { RequestLocals } from "../../../../../server/locals";
import { testRuntimeEnv, workerBindings } from "../../../../../server/runtime";

export const prerender = false;

/** Admin sign-in and CSRF are enforced by src/middleware.ts. */
export const POST: APIRoute = async ({ request, locals }) => {
  if (Number(request.headers.get("content-length")) > MAX_IMAGE_BYTES + 10_000) throw new ValidationError("image must be 5 MB or smaller");
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new ValidationError("no image was sent");
  if (file.size > MAX_IMAGE_BYTES) throw new ValidationError("image must be 5 MB or smaller");
  const bytes = await file.arrayBuffer();
  const image = imageType(new Uint8Array(bytes.slice(0, 12)));
  if (!image) throw new ValidationError("only JPEG, PNG and WebP images are allowed");

  const env = testRuntimeEnv(locals) ?? await workerBindings();
  if (!env.MEDIA) throw new Error("MEDIA bucket binding is missing");
  const db = await getDatabase(locals);
  const key = `blog/${crypto.randomUUID()}.${image.ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: image.type, cacheControl: "public, max-age=31536000, immutable" } });
  await db.insert(blogMedia).values({
    objectKey: key, contentType: image.type, size: file.size,
    uploadedBy: (locals as RequestLocals).adminEmail ?? "",
  });
  return jsonResponse({ url: MEDIA_URL + key }, { status: 201 });
};
