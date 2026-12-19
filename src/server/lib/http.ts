import { z } from "zod";
import { ValidationError } from "../errors";

export function parseQuery<T extends z.ZodType>(schema: T, url: URL): z.infer<T> {
  const result = schema.safeParse(Object.fromEntries(url.searchParams));
  if (!result.success) throw new ValidationError(z.prettifyError(result.error));
  return result.data;
}

export function parseJson<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) throw new ValidationError(z.prettifyError(result.error));
  return result.data;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new ValidationError("request content-type must be application/json");
  }
  try {
    return await request.json();
  } catch {
    throw new ValidationError("request body must be valid JSON");
  }
}

export function jsonResponse(body: unknown, init: { status?: number; revision?: number } = {}): Response {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (init.revision !== undefined) headers.set("X-Knowledge-Revision", String(init.revision));
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers });
}

export function errorResponse(requestId: string, status: number, code: string, message: string, details: string[] = []): Response {
  return new Response(JSON.stringify({ error: { code, message, details }, requestId }), {
    status,
    headers: { "Content-Type": "application/json", "X-Request-Id": requestId },
  });
}
