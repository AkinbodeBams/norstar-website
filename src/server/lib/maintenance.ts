import type { Settings } from "../dto/settings";

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 503 with Retry-After tells search engines the outage is temporary. */
export function maintenanceResponse({ maintenanceMessage, supportEmail }: Settings) {
  const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Under maintenance — Norstar BlockForge</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;font-family:system-ui,sans-serif;background:#04163a;color:#fff;padding:24px;box-sizing:border-box}a{color:#f2cd6b}</style>
<main><h1>Norstar BlockForge</h1><p>${esc(maintenanceMessage)}</p><p><a href="mailto:${esc(supportEmail)}">${esc(supportEmail)}</a></p></main></html>`;
  return new Response(body, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" },
  });
}
