import { beforeAll, describe, expect, it } from "vitest";
import { openDatabase } from "../src/server/db/client";
import { KnowledgeDao } from "../src/server/dao/knowledgeDao";
import { KnowledgeService } from "../src/server/services/knowledgeService";
import { runSeed } from "../src/server/db/seed";
import { resetDatabase } from "../src/server/db/reset";
import {
  DATABASE_URL, DEV_EMAIL, UNREACHABLE_URL, adminCsrf, adminWrite, devHeaders,
  freshDatabase, ids, jsonBody, request, withSql,
} from "./product-api.harness";

interface Product {
  code: string; name: string; description: string; sizeInches: number | null;
  category: { code: string; name: string };
  grade: { code: string; name: string } | null;
  dimensionsMm: { length: number | null; width: number | null; height: number | null } | null;
  defaultColourHex: string | null; toneHex: string | null;
  modelKey: string; imagePath: string; imageAlt: string;
  status: string; effectiveStatus: string; version: number;
  aliases: string[]; canonicalCode?: string;
}
interface Envelope { error: { code: string; message: string; details: string[] }; requestId: string }

const product = (body: { items: Product[] }, code: string) => body.items.find((item) => item.code === code);

async function revisionOf(path: string): Promise<number> {
  const response = await request(path);
  return Number(response.headers.get("x-knowledge-revision"));
}

beforeAll(async () => {
  await freshDatabase();
});

describe("seeded catalogue reads", () => {
  it("returns exactly 8 block products by default and 16 with status=all", async () => {
    const active = await jsonBody<{ items: Product[]; revision: number }>(await request("/api/v1/products"));
    expect(active.items).toHaveLength(8);
    expect(active.items.map((item) => item.code).sort()).toEqual([
      "hollow-6inch", "hollow-9inch", "lebanese-6inch", "lebanese-9inch",
      "plus-6inch", "plus-9inch", "stone-dust-6inch", "stone-dust-9inch",
    ]);
    const all = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?status=all"));
    expect(all.items).toHaveLength(16);
    expect(Number((await request("/api/v1/products")).headers.get("x-knowledge-revision"))).toBe(active.revision);
  });

  it("serves the complete product profile metadata", async () => {
    const body = await jsonBody<{ item: Product }>(await request("/api/v1/products/stone-dust-9inch"));
    expect(body.item).toMatchObject({
      code: "stone-dust-9inch",
      name: "Industrial Grade Block",
      sizeInches: 9,
      category: { code: "hollow", name: "Hollow" },
      grade: { code: "industrial", name: "Industrial Grade" },
      dimensionsMm: { length: 450, width: 225, height: 225 },
      defaultColourHex: null,
      toneHex: "#494848",
      modelKey: "concrete",
      imagePath: "/catalogue/stone-dust-9inch.webp",
      imageAlt: "9-inch industrial grade block",
      status: "active",
      effectiveStatus: "active",
      version: 1,
    });
    expect(body.item.aliases).toEqual(["stone-dust-hollow", "stone-dust-hollow-9"]);
    const six = await jsonBody<{ item: Product }>(await request("/api/v1/products/stone-dust-6inch"));
    expect(six.item.dimensionsMm).toEqual({ length: 450, width: 150, height: 225 });
    expect(six.item.aliases).toEqual(["stone-dust-hollow-6"]);
  });

  it("filters by category including children, grade and size", async () => {
    const root = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?category=hollow-porous"));
    expect(root.items).toHaveLength(8);
    const porous = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?category=porous"));
    expect(porous.items.map((item) => item.code).sort()).toEqual(["lebanese-6inch", "lebanese-9inch"]);
    const grade = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?grade=industrial"));
    expect(grade.items).toHaveLength(2);
    const six = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?size=6"));
    expect(six.items).toHaveLength(4);
    const none = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?grade=nope"));
    expect(none.items).toHaveLength(0);
  });

  it("resolves legacy codes and former names with canonicalCode", async () => {
    const legacy = await jsonBody<{ item: Product }>(await request("/api/v1/products/lebanese-9"));
    expect(legacy.item.code).toBe("lebanese-9inch");
    expect(legacy.item.canonicalCode).toBe("lebanese-9inch");
    expect(legacy.item.name).toBe("Porous block");
    const direct = await jsonBody<{ item: Product }>(await request("/api/v1/products/lebanese-9inch"));
    expect(direct.item.canonicalCode).toBeUndefined();
    const formerGrade = await jsonBody<{ item: { code: string; canonicalCode?: string } }>(
      await request("/api/v1/grades/Stone%20Dust"),
    );
    expect(formerGrade.item.code).toBe("industrial");
    expect(formerGrade.item.canonicalCode).toBe("industrial");
  });

  it("serves health, colours and the OpenAPI document", async () => {
    const health = await jsonBody<{ service: string; database: string; revision: number }>(await request("/api/v1/health"));
    expect(health).toMatchObject({ service: "ok", database: "ok" });
    const colours = await jsonBody<{ items: { code: string; hex: string }[] }>(await request("/api/v1/colours"));
    expect(colours.items).toHaveLength(8);
    expect(colours.items[0]).toMatchObject({ code: "natural-grey", hex: "#a3a3a3" });
    const doc = await jsonBody<{ openapi: string; paths: Record<string, unknown>; components: { securitySchemes: Record<string, unknown> } }>(
      await request("/api/v1/openapi.json"),
    );
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths).toHaveProperty("/products");
    expect(doc.paths).toHaveProperty("/admin/products");
    expect(doc.components.securitySchemes).toHaveProperty("CloudflareAccess");
    expect(doc.components.securitySchemes).toHaveProperty("CsrfToken");
  });

  it("exposes catalogueData with flat status=all DTO arrays for the website adapter", async () => {
    const handle = await openDatabase({ connectionString: DATABASE_URL });
    try {
      const service = new KnowledgeService(new KnowledgeDao());
      const data = await service.catalogueData(handle.db);
      expect(data.categories).toHaveLength(5);
      expect(data.grades).toHaveLength(4);
      expect(data.products).toHaveLength(16);
      expect(data.colours).toHaveLength(8);
      expect(data.products.find((item) => item.code === "interlock-block")).toMatchObject({
        effectiveStatus: "inactive",
        modelKey: "iblock",
        imagePath: "/catalogue/interlock-block.webp",
      });
      expect(data.revision).toBe(await revisionOf("/api/v1/health"));
    } finally {
      await handle.client.end();
    }
  });
});

describe("conditional reads, HEAD and CORS", () => {
  it("honours If-None-Match with 304 (strong, weak and *) and 200 after a write", async () => {
    const first = await request("/api/v1/products");
    const etag = first.headers.get("etag")!;
    expect(etag).toMatch(/^"[0-9a-f]{64}"$/);

    const strong = await request("/api/v1/products", { headers: { "If-None-Match": etag } });
    expect(strong.status).toBe(304);
    expect(await strong.text()).toBe("");
    expect(strong.headers.get("etag")).toBe(etag);
    const weak = await request("/api/v1/products", { headers: { "If-None-Match": `W/${etag}` } });
    expect(weak.status).toBe(304);
    const star = await request("/api/v1/products", { headers: { "If-None-Match": "*" } });
    expect(star.status).toBe(304);

    const csrf = await adminCsrf();
    const colour = await jsonBody<{ item: { version: number } }>(await request("/api/v1/colours/charcoal"));
    const write = await adminWrite("/api/v1/admin/colours/charcoal", "PATCH", { version: colour.item.version, name: "Charcoal Grey" }, csrf);
    expect(write.status).toBe(200);

    const after = await request("/api/v1/products", { headers: { "If-None-Match": etag } });
    expect(after.status).toBe(200);
    expect(after.headers.get("etag")).not.toBe(etag);
  });

  it("serves HEAD with the same headers as GET and an empty body", async () => {
    const get = await request("/api/v1/products");
    const head = await request("/api/v1/products", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("etag")).toBe(get.headers.get("etag"));
    expect(head.headers.get("x-knowledge-revision")).toBe(get.headers.get("x-knowledge-revision"));
    expect(await head.text()).toBe("");
    const notModified = await request("/api/v1/products", {
      method: "HEAD", headers: { "If-None-Match": get.headers.get("etag")! },
    });
    expect(notModified.status).toBe(304);
    expect(await notModified.text()).toBe("");
  });

  it("applies open CORS only to public reads and answers preflight", async () => {
    const get = await request("/api/v1/products");
    expect(get.headers.get("access-control-allow-origin")).toBe("*");
    expect(get.headers.get("access-control-expose-headers")).toContain("ETag");
    const preflight = await request("/api/v1/products", { method: "OPTIONS" });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
    expect(preflight.headers.get("access-control-allow-methods")).toContain("HEAD");
    const admin = await request("/api/v1/admin/changes", { method: "OPTIONS" });
    expect(admin.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("returns uniform error envelopes for unknown routes and methods", async () => {
    const missing = await jsonBody<Envelope>(await request("/api/v1/products/nope"));
    expect(missing.error.code).toBe("NOT_FOUND");
    expect(missing.requestId).toBeTruthy();
    const unknown = await request("/api/v1/definitely-not-a-route");
    expect(unknown.status).toBe(404);
    expect((await jsonBody<Envelope>(unknown)).error.code).toBe("NOT_FOUND");
    const wrongMethod = await request("/api/v1/products", { method: "POST" });
    expect(wrongMethod.status).toBe(405);
    expect((await jsonBody<Envelope>(wrongMethod)).error.code).toBe("METHOD_NOT_ALLOWED");
  });
});

describe("admin authentication and CSRF", () => {
  it("refuses writes without a valid admin login, before touching the database", async () => {
    const anonymous = await request("/api/v1/admin/categories/hollow", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: 1, name: "x" }),
    }, { hyperdriveUrl: UNREACHABLE_URL });
    expect(anonymous.status).toBe(401);
    expect((await jsonBody<Envelope>(anonymous)).error.code).toBe("UNAUTHORIZED");
    const wrongEmail = await request("/api/v1/admin/categories/hollow", {
      method: "PATCH",
      headers: { "content-type": "application/json", "X-Norstar-Dev-Admin": "someone-else@example.test" },
      body: JSON.stringify({ version: 1, name: "x" }),
    });
    expect(wrongEmail.status).toBe(401);
    const devDisabled = await request("/api/v1/admin/categories/hollow", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...devHeaders },
      body: JSON.stringify({ version: 1, name: "x" }),
    }, { devAdmin: false });
    expect(devDisabled.status).toBe(401);
  });

  it("signs a plain browser in with a signed dev cookie on admin page visits", async () => {
    const visit = await request("/admin", { headers: { "user-agent": "test-browser" } });
    expect(visit.status).not.toBe(401);
    const cookies = visit.headers.getSetCookie?.() ?? [];
    const devCookie = cookies.find((header) => header.startsWith("norstar_admin_dev="));
    expect(devCookie).toBeTruthy();
    expect(devCookie).toContain("HttpOnly");
    const csrf = await adminCsrf();
    // The cookie alone authenticates API writes; no header needed.
    // Description-only patch: no aliases or shared-fixture names are touched.
    const write = await request("/api/v1/admin/products/stone-dust-9inch", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: `${devCookie!.split(";")[0]}; ${csrf.cookie}`,
        "X-Norstar-Csrf": csrf.token,
      },
      body: JSON.stringify({ version: 1, description: "Cookie write" }),
    });
    expect(write.status).toBe(200);
    // A tampered signature is rejected before the database.
    const tampered = await request("/api/v1/admin/products/stone-dust-9inch", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        cookie: `norstar_admin_dev=${DEV_EMAIL}.deadbeef; ${csrf.cookie}`,
        "X-Norstar-Csrf": csrf.token,
      },
      body: JSON.stringify({ version: 1, description: "No" }),
    });
    expect(tampered.status).toBe(401);
  });

  it("requires the double-submit CSRF token and a same-origin Origin", async () => {
    const noCsrf = await adminWrite("/api/v1/admin/categories/hollow", "PATCH", { version: 1, status: "active" });
    expect(noCsrf.status).toBe(403);
    expect((await jsonBody<Envelope>(noCsrf)).error.code).toBe("CSRF_FAILED");
    const csrf = await adminCsrf();
    const crossOrigin = await request("/api/v1/admin/categories/hollow", {
      method: "PATCH",
      headers: {
        "content-type": "application/json", ...devHeaders,
        cookie: csrf.cookie, "X-Norstar-Csrf": csrf.token, Origin: "https://evil.example",
      },
      body: JSON.stringify({ version: 1, status: "active" }),
    });
    expect(crossOrigin.status).toBe(403);
  });

  it("returns 503 when the database is down, after authentication", async () => {
    const health = await jsonBody<Envelope>(await request("/api/v1/health", undefined, { hyperdriveUrl: UNREACHABLE_URL }));
    expect(health.error.code).toBe("DATABASE_UNAVAILABLE");
    const csrf = await adminCsrf();
    const write = await adminWrite("/api/v1/admin/categories/hollow", "PATCH", { version: 1, status: "active" }, csrf, { hyperdriveUrl: UNREACHABLE_URL });
    expect(write.status).toBe(503);
    expect((await jsonBody<Envelope>(write)).error.code).toBe("DATABASE_UNAVAILABLE");
    const publicRead = await request("/api/v1/products", undefined, { hyperdriveUrl: UNREACHABLE_URL });
    expect(publicRead.status).toBe(503);
  });
});

describe("writes: status, renames, revisions and safe errors", () => {
  it("keeps inactive items visible with status filters and nested in the inactive catalogue", async () => {
    const grade = await jsonBody<{ item: { version: number } }>(await request("/api/v1/grades/plus"));
    const csrf = await adminCsrf();
    const hide = await adminWrite("/api/v1/admin/grades/plus", "PATCH", { version: grade.item.version, status: "inactive" }, csrf);
    expect(hide.status).toBe(200);

    const defaultList = await jsonBody<{ items: Product[] }>(await request("/api/v1/products"));
    expect(product(defaultList, "plus-9inch")).toBeUndefined();
    const inactiveList = await jsonBody<{ items: Product[] }>(await request("/api/v1/products?status=inactive"));
    expect(product(inactiveList, "plus-9inch")).toMatchObject({ status: "active", effectiveStatus: "inactive" });

    // The active hollow category must appear as the ancestor of inactive items.
    const tree = await jsonBody<{ categories: { code: string; grades: { code: string }[]; children: unknown[] }[] }>(
      await request("/api/v1/catalogue?status=inactive"),
    );
    const hollowPorous = tree.categories.find((node) => node.code === "hollow-porous");
    expect(hollowPorous).toBeDefined();
    const hollow = (hollowPorous!.children as { code: string; grades: { code: string }[] }[]).find((node) => node.code === "hollow");
    expect(hollow?.grades.map((item) => item.code)).toContain("plus");

    const restore = await adminWrite("/api/v1/admin/grades/plus", "PATCH", { version: grade.item.version + 1, status: "active" }, csrf);
    expect(restore.status).toBe(200);
  });

  it("activating a category restores its products without editing them", async () => {
    const category = await jsonBody<{ item: { version: number } }>(await request("/api/v1/categories/interlocking?status=all"));
    const csrf = await adminCsrf();
    const activate = await adminWrite("/api/v1/admin/categories/interlocking", "PATCH", { version: category.item.version, status: "active" }, csrf);
    expect(activate.status).toBe(200);
    const products = await jsonBody<{ items: Product[] }>(await request("/api/v1/products"));
    expect(products.items).toHaveLength(15); // 8 blocks + 7 interlocking, pavers still hidden
    expect(product(products, "interlock-block")).toMatchObject({ status: "active", effectiveStatus: "active", version: 1 });
    expect(product(products, "square-paver")).toBeUndefined();
  });

  it("renames a grade across both sizes with one revision, one change and a former-name alias", async () => {
    const before = await revisionOf("/api/v1/health");
    const grade = await jsonBody<{ item: { version: number; aliases: string[] } }>(await request("/api/v1/grades/industrial"));
    const csrf = await adminCsrf();
    const renamed = await adminWrite("/api/v1/admin/grades/industrial", "PATCH", { version: grade.item.version, name: "Premium Grade" }, csrf);
    expect(renamed.status).toBe(200);
    expect(Number(renamed.headers.get("x-knowledge-revision"))).toBe(before + 1);

    for (const code of ["stone-dust-9inch", "stone-dust-6inch"]) {
      const item = await jsonBody<{ item: Product }>(await request(`/api/v1/products/${code}`));
      expect(item.item.name).toBe("Premium Grade Block");
      expect(item.item.code).toBe(code);
      expect(item.item.grade?.name).toBe("Premium Grade");
    }
    const gradeAfter = await jsonBody<{ item: { aliases: string[] } }>(await request("/api/v1/grades/industrial"));
    expect(gradeAfter.item.aliases).toContain("Industrial Grade");

    const changes = await jsonBody<{ changes: Record<string, unknown>[] }>(await request(`/api/v1/changes?since=${before}`));
    expect(changes.changes).toHaveLength(1);
    expect(changes.changes[0]).toMatchObject({ entityType: "grade", entityCode: "industrial", action: "updated", revision: before + 1 });
    expect(changes.changes[0]).not.toHaveProperty("actor");
    const history = await jsonBody<{ changes: { actor: string }[] }>(
      await request(`/api/v1/admin/changes?since=${before}`, { headers: devHeaders }),
    );
    expect(history.changes[0]?.actor).toBe(DEV_EMAIL);

    const restored = await adminWrite("/api/v1/admin/grades/industrial", "PATCH", { version: grade.item.version + 1, name: "Industrial Grade" }, csrf);
    expect(restored.status).toBe(200);
    const gradeFinal = await jsonBody<{ item: { aliases: string[] } }>(await request("/api/v1/grades/industrial"));
    expect(gradeFinal.item.aliases.filter((alias) => alias === "Industrial Grade")).toHaveLength(1);
  });

  it("returns 409 for stale versions without bumping the revision", async () => {
    const before = await revisionOf("/api/v1/health");
    const csrf = await adminCsrf();
    const stale = await adminWrite("/api/v1/admin/products/stone-dust-6inch", "PATCH", { version: 999, description: "stale write" }, csrf);
    expect(stale.status).toBe(409);
    const envelope = await jsonBody<Envelope>(stale);
    expect(envelope.error.code).toBe("CONFLICT");
    expect(envelope.error.details).toContain("version");
    expect(envelope.requestId).toBeTruthy();
    expect(await revisionOf("/api/v1/health")).toBe(before);
  });

  it("returns safe 400 envelopes for malformed bodies and code in PATCH", async () => {
    const csrf = await adminCsrf();
    const malformed = await adminWrite("/api/v1/admin/categories/hollow", "PATCH", "{not json", csrf);
    expect(malformed.status).toBe(400);
    expect((await jsonBody<Envelope>(malformed)).error.code).toBe("VALIDATION_ERROR");
    const wrongType = await request("/api/v1/admin/categories/hollow", {
      method: "PATCH",
      headers: { "content-type": "text/plain", ...devHeaders, cookie: csrf.cookie, "X-Norstar-Csrf": csrf.token },
      body: "version=1",
    });
    expect(wrongType.status).toBe(400);
    const withCode = await adminWrite("/api/v1/admin/categories/hollow", "PATCH", { version: 1, code: "renamed" }, csrf);
    expect(withCode.status).toBe(400);
    expect((await jsonBody<Envelope>(withCode)).error.message).toContain("immutable");
  });

  it("returns 409 for duplicate codes and alias collisions", async () => {
    const csrf = await adminCsrf();
    const duplicate = await adminWrite("/api/v1/admin/categories", "POST", { code: "hollow", name: "Duplicate" }, csrf);
    expect(duplicate.status).toBe(409);
    expect((await jsonBody<Envelope>(duplicate)).error.code).toBe("CONFLICT");

    const fixtures = await ids();
    const aliasCollision = await adminWrite("/api/v1/admin/products", "POST", {
      code: "lebanese-9", // legacy alias of lebanese-9inch
      categoryId: fixtures.categories.porous,
      gradeId: fixtures.grades["porous-standard"],
      modelKey: "lebanese",
      imagePath: "/catalogue/lebanese-9inch.webp",
      imageAlt: "porous block",
    }, csrf);
    expect(aliasCollision.status).toBe(409);
  });

  it("rejects category cycles and cross-category grades with safe 422s", async () => {
    const csrf = await adminCsrf();
    const fixtures = await ids();
    const root = await jsonBody<{ item: { version: number } }>(await request("/api/v1/categories/hollow-porous"));
    const cycle = await adminWrite("/api/v1/admin/categories/hollow-porous", "PATCH", {
      version: root.item.version, parentId: fixtures.categories.hollow,
    }, csrf);
    expect(cycle.status).toBe(422);
    expect((await jsonBody<Envelope>(cycle)).error.code).toBe("BUSINESS_RULE");

    const selfParent = await adminWrite("/api/v1/admin/categories/hollow-porous", "PATCH", {
      version: root.item.version, parentId: fixtures.categories["hollow-porous"],
    }, csrf);
    expect(selfParent.status).toBe(422);

    const crossGrade = await adminWrite("/api/v1/admin/products", "POST", {
      code: "bad-cross-grade",
      categoryId: fixtures.categories.porous,
      gradeId: fixtures.grades.industrial,
      modelKey: "concrete",
      imagePath: "/catalogue/hollow-9inch.webp",
      imageAlt: "bad",
    }, csrf);
    expect(crossGrade.status).toBe(422);
    const missingProduct = await request("/api/v1/products/bad-cross-grade?status=all");
    expect(missingProduct.status).toBe(404);
  });

  it("rejects unregistered model keys and can create then patch a colour", async () => {
    const csrf = await adminCsrf();
    const fixtures = await ids();
    const badModel = await adminWrite("/api/v1/admin/products", "POST", {
      code: "bad-model",
      categoryId: fixtures.categories.hollow,
      gradeId: fixtures.grades.standard,
      modelKey: "not-a-model",
      imagePath: "/catalogue/hollow-9inch.webp",
      imageAlt: "bad",
    }, csrf);
    expect(badModel.status).toBe(400);

    const created = await adminWrite("/api/v1/admin/colours", "POST", { code: "test-ochre", name: "Test ochre", hex: "#c28a2b" }, csrf);
    expect(created.status).toBe(201);
    const patched = await adminWrite("/api/v1/admin/colours/test-ochre", "PATCH", { version: 1, status: "inactive" }, csrf);
    expect(patched.status).toBe(200);
    const history = await jsonBody<{ changes: { entityCode: string; actor: string }[] }>(
      await request("/api/v1/admin/changes?since=0&limit=500", { headers: devHeaders }),
    );
    expect(history.changes.some((change) => change.entityCode === "test-ochre" && change.actor === DEV_EMAIL)).toBe(true);
  });
});

describe("seed rerun and reset safety", () => {
  it("seeding twice creates no duplicates and preserves edits", async () => {
    const csrf = await adminCsrf();
    const edited = await adminWrite("/api/v1/admin/products/stone-dust-6inch", "PATCH", { version: 1, description: "Edited through the admin API" }, csrf);
    expect(edited.status).toBe(200);

    await runSeed(DATABASE_URL);
    await runSeed(DATABASE_URL);

    const counts = await withSql(async (client) => ({
      products: (await client.query("select count(*)::int n from products")).rows[0]!.n as number,
      categories: (await client.query("select count(*)::int n from categories")).rows[0]!.n as number,
      grades: (await client.query("select count(*)::int n from grades")).rows[0]!.n as number,
      colours: (await client.query("select count(*)::int n from colours")).rows[0]!.n as number,
      aliases: (await client.query("select count(*)::int n from aliases")).rows[0]!.n as number,
    }));
    // 21 legacy codes + 3 seeded former names + 2 grade rename aliases + 1 colour rename alias
    expect(counts).toEqual({ products: 16, categories: 5, grades: 4, colours: 9, aliases: 27 });

    const item = await jsonBody<{ item: Product }>(await request("/api/v1/products/stone-dust-6inch"));
    expect(item.item.description).toBe("Edited through the admin API");
    expect(item.item.modelKey).toBe("concrete");
    expect(item.item.imagePath).toBe("/catalogue/stone-dust-6inch.webp");
  });

  it("reset refuses any database whose name does not end in _test", async () => {
    await expect(resetDatabase("postgres://norstar:norstar_local_only@127.0.0.1:5432/norstar_knowledge")).rejects.toThrow(/_test/);
    await expect(resetDatabase("not a url")).rejects.toThrow(/_test/);
  });
});
