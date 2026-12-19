#!/usr/bin/env node
// Runtime acceptance for the product admin/API. Run against a local Worker:
//   node scripts/verify-product-api.mjs http://127.0.0.1:4323
// It mutates and then restores catalogue names/status, so use only a local database.
import { setTimeout as delay } from "node:timers/promises";

const base = (process.argv[2] ?? "http://127.0.0.1:4323").replace(/\/$/, "");
const devEmail = process.env.ADMIN_DEV_EMAIL ?? "developer@example.test";
const results = [];
let cookies = new Map();

function check(name, passed, detail = "") {
  results.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function mergeCookies(response) {
  const setCookie = response.headers.getSetCookie?.() ?? [];
  for (const header of setCookie) {
    const [pair] = header.split(";");
    const [name, value] = pair.split("=");
    cookies.set(name.trim(), (value ?? "").trim());
  }
}

async function request(path, init = {}, { useCookies = true } = {}) {
  const headers = new Headers(init.headers);
  if (useCookies && cookies.size) headers.set("Cookie", [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "));
  let response = await fetch(new URL(path, base), { ...init, headers });
  // astro preview's miniflare proxy drops the first request after some admin
  // 401s (HTML 500 from dispatchFetch); wrangler dev never does. Retry once.
  const contentType = response.headers.get("content-type") ?? "";
  if (response.status >= 500 && !contentType.includes("application/json")) {
    response = await fetch(new URL(path, base), { ...init, headers });
  }
  mergeCookies(response);
  return response;
}

async function json(response) {
  try { return await response.json(); } catch { return null; }
}

function errorOk(response, body) {
  return Boolean(body?.error?.code && body?.error?.message && Array.isArray(body?.error?.details) && typeof body?.requestId === "string");
}

const csrfResponse = await request("/api/v1/admin/csrf", { headers: { "X-Norstar-Dev-Admin": devEmail } });
const csrf = await json(csrfResponse);
const adminHeaders = {
  "Content-Type": "application/json",
  "X-Norstar-Dev-Admin": devEmail,
  "X-Norstar-Csrf": csrf?.csrfToken ?? csrf?.token ?? "",
  "x-csrf-token": csrf?.csrfToken ?? csrf?.token ?? "",
};

const health = await request("/api/v1/health");
check("health", health.status === 200 && (await json(health))?.database === "ok", `status ${health.status}`);

const products = await json(await request("/api/v1/products"));
check("default products", products?.items?.length === 8, `got ${products?.items?.length}`);
check("revision header", (await request("/api/v1/products")).headers.get("X-Knowledge-Revision") === String(products.revision));

const all = await json(await request("/api/v1/products?status=all"));
check("all products", all?.items?.length === 16, `got ${all?.items?.length}`);

const alias = await json(await request("/api/v1/products/lebanese-9"));
check("legacy code", alias?.item?.code === "lebanese-9inch" && alias?.item?.canonicalCode === "lebanese-9inch", alias?.item?.code);

const initial = await request("/api/v1/products/stone-dust-9inch");
const etag = initial.headers.get("ETag");
const conditional = await request("/api/v1/products/stone-dust-9inch", { headers: { "If-None-Match": etag } });
check("conditional 304", conditional.status === 304 && conditional.headers.get("ETag") === etag);

const unauth = await request("/api/v1/admin/grades/industrial", {
  method: "PATCH",
  headers: { "Content-Type": "application/json", "X-Norstar-Csrf": "x", "x-csrf-token": "x" },
  body: JSON.stringify({ version: 1, name: "Should not happen" }),
});
check("unauthorised write", unauth.status === 401 && errorOk(unauth, await json(unauth)));

const grade = await json(await request("/api/v1/grades/industrial"));
const beforeRevision = Number(grade.revision);
const rename = await request("/api/v1/admin/grades/industrial", {
  method: "PATCH",
  headers: adminHeaders,
  body: JSON.stringify({ version: grade.item.version, name: "Premium Grade" }),
});
const renamed = await json(rename);
check("grade rename", rename.status === 200 && Number(renamed.revision) === beforeRevision + 1, `status ${rename.status}`);

const renamedProducts = await Promise.all(["stone-dust-9inch", "stone-dust-6inch"].map(async (code) => {
  const response = await json(await request(`/api/v1/products/${code}`));
  return response?.item?.name;
}));
check("renamed both sizes", renamedProducts.every((name) => name === "Premium Grade Block"), renamedProducts.join(", "));

const renamedGrade = await json(await request("/api/v1/grades/industrial"));
check("former name alias", renamedGrade?.item?.aliases?.includes("Industrial Grade") === true, (renamedGrade?.item?.aliases ?? []).join(", "));

const changes = await json(await request("/api/v1/changes?since=0"));
check("change feed", changes?.changes?.some((change) => change.entityCode === "industrial" && change.after?.name === "Premium Grade") === true);
check("actor hidden", changes?.changes?.every((change) => !Object.hasOwn(change, "actor")) === true);

const stale = await request("/api/v1/admin/grades/industrial", {
  method: "PATCH",
  headers: adminHeaders,
  body: JSON.stringify({ version: 1, name: "Stale write" }),
});
check("stale version", stale.status === 409 && errorOk(stale, await json(stale)));

const activate = await json(await request("/api/v1/categories/interlocking?status=all"));
await request("/api/v1/admin/categories/interlocking", {
  method: "PATCH",
  headers: adminHeaders,
  body: JSON.stringify({ version: activate?.item?.version ?? 1, status: "active" }),
});
const afterActivate = await json(await request("/api/v1/products"));
check("activated products", afterActivate?.items?.length === 15, `got ${afterActivate?.items?.length}`);
await request("/api/v1/admin/categories/interlocking", {
  method: "PATCH",
  headers: adminHeaders,
  body: JSON.stringify({ version: (await json(await request("/api/v1/categories/interlocking?status=all"))).item.version, status: "inactive" }),
});

await delay(1000); // allow the local cache TTL override to expire
const homepage = await request("/");
const homepageHtml = await homepage.text();
check("homepage propagation", homepageHtml.includes("Premium Grade Block"), `status ${homepage.status}`);

const productPage = await request("/products/stone-dust-9inch/");
const productHtml = await productPage.text();
check("product page propagation", productPage.status === 200 && productHtml.includes("Premium Grade Block"), `status ${productPage.status}`);

const enquiryPage = await request("/?form=enquiry");
const enquiryHtml = await enquiryPage.text();
check("enquiry propagation", enquiryHtml.includes("Premium grade hollow blocks"), `status ${enquiryPage.status}`);

const knowledge = await json(await request("/api/knowledge/v1"));
check("knowledge propagation", knowledge?.products?.some((product) => product.id === "stone-dust-9inch" && product.name === "Premium Grade Block") === true);

const restore = await json(await request("/api/v1/grades/industrial"));
await request("/api/v1/admin/grades/industrial", {
  method: "PATCH",
  headers: adminHeaders,
  body: JSON.stringify({ version: restore.item.version, name: "Industrial Grade" }),
});
const restored = await json(await request("/api/v1/products/stone-dust-9inch"));
check("restored baseline", restored?.item?.name === "Industrial Grade Block", restored?.item?.name);

const failed = results.filter((result) => !result.passed);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
