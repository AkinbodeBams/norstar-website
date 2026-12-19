import type { APIRoute } from "astro";
import process from "node:process";
import { validateEnquiry } from "../../lib/enquiry-schema";
import { deliverEnquiry } from "../../lib/enquiry-delivery";
import { loadSiteKnowledge } from "../../knowledge/loader";

function logEnquiry(prefix: string, detail: Record<string, unknown>) {
  const line = JSON.stringify({
    level: prefix === "error" ? "error" : "info",
    ts: new Date().toISOString(),
    component: "api/enquiry",
    ...detail,
  });
  if (prefix === "error") console.error(line);
  else console.log(line);
}
export const prerender = false;
const attempts = new Map<string, number[]>();
export const POST: APIRoute = async ({ request, clientAddress, locals }) => {
  const json = request.headers.get("accept")?.includes("application/json");
  const respond = (
    status: number,
    body: { ok: boolean; message: string; errors?: Record<string, string> },
  ) => {
    const headers = {
      "Cache-Control": "no-store",
      "Content-Type": json ? "application/json" : "text/html; charset=utf-8",
    };
    if (json) return new Response(JSON.stringify(body), { status, headers });
    const escape = (s: string) =>
      s.replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c]!,
      );
    const messages = [body.message, ...Object.values(body.errors ?? {})].map(
      escape,
    );
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Norstar — Enquiry</title><style>body{margin:0;padding:48px 24px;background:#041e3b;color:white;font:18px/1.6 Arial,sans-serif}main{max-width:640px;margin:10vh auto}h1{font-size:36px}a{color:#f4cd75;display:inline-block;margin:16px 24px 0 0}a:focus{outline:3px solid #e3952a;outline-offset:5px}</style></head><body><main><h1>${body.ok ? "Enquiry sent." : "Enquiry not sent."}</h1>${messages.map((message) => `<p>${message}</p>`).join("")}<a href="/#enquiry">Return to the enquiry form</a><a href="mailto:info@norstarbf.com">Email info@norstarbf.com</a></main></body></html>`,
      { status, headers },
    );
  };
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return respond(403, {
      ok: false,
      message: "Please submit the form from the Norstar website.",
    });
  if (Number(request.headers.get("content-length") ?? 0) > 16384)
    return respond(413, {
      ok: false,
      message: "Please shorten your project details.",
    });
  let form: FormData;
  try {
    // Retain the former Node adapter's 16 KiB limit for streamed requests.
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 16384) {
          await reader.cancel();
          return respond(413, { ok: false, message: "Please shorten your project details." });
        }
        chunks.push(value);
      }
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    form = await new Response(body, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return respond(400, {
      ok: false,
      message: "Please check your form and try again.",
    });
  }
  const knowledge = await loadSiteKnowledge(locals);
  const { data, errors } = validateEnquiry(form, knowledge.products);
  if (Object.keys(errors).length) {
    logEnquiry("info", {
      event: "validation_failed",
      key: clientAddress || "unknown",
      errors,
    });
    return respond(400, {
      ok: false,
      message: "Please check the highlighted details.",
      errors,
    });
  }
  const now = Date.now();
  const key = clientAddress || "unknown";
  // Small-instance protection. Use a shared edge limit before a multi-instance deployment.
  for (const [address, times] of attempts)
    if (times.every((time) => now - time > 600000)) attempts.delete(address);
  const recent = (attempts.get(key) ?? []).filter(
    (time) => now - time < 600000,
  );
  if (recent.length >= 3)
    return respond(429, {
      ok: false,
      message:
        "Please wait a few minutes before sending another enquiry, or email info@norstarbf.com.",
    });
  const config = {
    apiKey: process.env.RESEND_API_KEY || import.meta.env.RESEND_API_KEY,
    from: process.env.ENQUIRY_FROM || import.meta.env.ENQUIRY_FROM,
    adminEmail: process.env.ADMIN_EMAIL || import.meta.env.ADMIN_EMAIL,
  };
  if (config.apiKey && config.from) attempts.set(key, [...recent, now]);
  const result = await deliverEnquiry(data, config);
  logEnquiry(result.ok ? "info" : "error", {
    event: "delivery",
    key,
    ok: result.ok,
    status: result.status,
    providerStatus: result.providerStatus,
    providerBody: result.providerBody,
  });
  return respond(result.status, result);
};
