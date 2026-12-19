/** Static OpenAPI 3.1 document served at /api/v1/openapi.json. */

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

const STATUS = { type: "string", enum: ["active", "inactive"] } as const;
const REF = { $ref: "#/components/schemas/Ref" } as const;
const BASE = {
  code: { type: "string" },
  name: { type: "string" },
  sortOrder: { type: "integer" },
  status: STATUS,
  effectiveStatus: STATUS,
  version: { type: "integer", minimum: 1 },
  aliases: { type: "array", items: { type: "string" } },
  canonicalCode: { type: "string", description: "Present when the request used a legacy code or former name." },
} as const;

const READ_ERRORS = {
  "400": errorResponse("Invalid query parameters"),
  "304": { description: "Not modified; the supplied If-None-Match matches the current representation" },
  "500": errorResponse("Unexpected server error"),
  "503": errorResponse("Database unavailable"),
} as const;
const NOT_FOUND_ERROR = { "404": errorResponse("Unknown code or item not visible with this status filter") } as const;

const statusQuery = {
  name: "status", in: "query", required: false,
  schema: { type: "string", enum: ["active", "all", "inactive"], default: "active" },
  description: "Default returns effectively active items only.",
} as const;

function jsonOk(schema: unknown, description: string, extra: Record<string, unknown> = {}) {
  return {
    "200": {
      description,
      headers: {
        ETag: { schema: { type: "string" }, description: "SHA-256 of revision + path/query + body" },
        "X-Knowledge-Revision": { schema: { type: "integer" } },
      },
      content: { "application/json": { schema } },
    },
    ...READ_ERRORS,
    ...extra,
  };
}

function revisionOf(item: unknown) {
  return { type: "object", required: ["revision"], properties: { revision: { type: "integer" }, ...(item as object) } };
}

function collection(item: unknown) {
  return revisionOf({ items: { type: "array", items: item } });
}

const getHead = (operation: Record<string, unknown>) => ({
  get: operation,
  head: { ...operation, responses: operation.responses, description: "Same headers as GET, empty body." },
});

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Norstar Product Knowledge API",
    version: "1.0.0",
    description: [
      "Single source of truth for Norstar product profiles. Refer to products by `code`, never by name.",
      "Consumers detect changes by storing the last `revision`, calling `/changes?since={revision}` before generating content,",
      "and by honouring ETag/If-None-Match on every read.",
      "Public reads are unauthenticated with open CORS. Admin writes require a verified Cloudflare Access email",
      "(or the local development header) plus the double-submit CSRF header.",
    ].join("\n"),
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      CloudflareAccess: {
        type: "apiKey", in: "header", name: "Cf-Access-Jwt-Assertion",
        description: "Cloudflare Access application JWT, verified against TEAM_DOMAIN JWKS and POLICY_AUD; email must be allow-listed.",
      },
      DevAdmin: {
        type: "apiKey", in: "header", name: "X-Norstar-Dev-Admin",
        description: "Local development only: exact ADMIN_DEV_EMAIL value, active only when ADMIN_DEV_MODE=true.",
      },
      CsrfToken: {
        type: "apiKey", in: "header", name: "X-Norstar-Csrf",
        description: "Double-submit token from GET /admin/csrf; must match the norstar_admin_csrf HttpOnly cookie on unsafe writes.",
      },
    },
    schemas: {
      Error: {
        type: "object", required: ["error", "requestId"],
        properties: {
          error: {
            type: "object", required: ["code", "message", "details"],
            properties: {
              code: { type: "string" }, message: { type: "string" },
              details: { type: "array", items: { type: "string" } },
            },
          },
          requestId: { type: "string" },
        },
      },
      Ref: { type: "object", required: ["code", "name"], properties: { code: { type: "string" }, name: { type: "string" } } },
      Category: {
        type: "object",
        properties: { ...BASE, description: { type: "string" }, parentCode: { type: ["string", "null"] } },
      },
      Grade: { type: "object", properties: { ...BASE, category: REF } },
      Product: {
        type: "object",
        properties: {
          ...BASE,
          name: { type: "string", description: "Display name: nameOverride, otherwise '{grade name} Block'." },
          description: { type: "string" },
          sizeInches: { type: ["integer", "null"] },
          category: REF,
          grade: { anyOf: [REF, { type: "null" }] },
          dimensionsMm: {
            anyOf: [{ type: "null" }, {
              type: "object",
              properties: {
                length: { type: ["integer", "null"] },
                width: { type: ["integer", "null"] },
                height: { type: ["integer", "null"] },
              },
            }],
          },
          defaultColourHex: { type: ["string", "null"], pattern: "^#[0-9a-f]{6}$" },
          toneHex: { type: ["string", "null"], pattern: "^#[0-9a-f]{6}$" },
          modelKey: { type: "string", description: "One of the keys registered in src/knowledge/model-registry.ts" },
          imagePath: { type: "string" },
          imageAlt: { type: "string" },
        },
      },
      Colour: { type: "object", properties: { ...BASE, hex: { type: "string", pattern: "^#[0-9a-f]{6}$" } } },
      CatalogueNode: {
        type: "object",
        properties: {
          ...BASE,
          description: { type: "string" },
          parentCode: { type: ["string", "null"] },
          grades: { type: "array", items: { $ref: "#/components/schemas/Grade" } },
          products: { type: "array", items: { $ref: "#/components/schemas/Product" } },
          children: { type: "array", items: { $ref: "#/components/schemas/CatalogueNode" } },
        },
      },
      Change: {
        type: "object",
        properties: {
          revision: { type: "integer" },
          entityType: { type: "string", enum: ["category", "grade", "product", "colour"] },
          entityCode: { type: "string" },
          action: { type: "string", enum: ["created", "updated"] },
          before: {}, after: {},
          createdAt: { type: "string", format: "date-time" },
        },
      },
      AdminChange: {
        allOf: [
          { $ref: "#/components/schemas/Change" },
          { type: "object", properties: { actor: { type: "string", description: "Verified admin email" } } },
        ],
      },
      ChangesPage: revisionOf({
        changes: { type: "array", items: { $ref: "#/components/schemas/Change" } },
        nextSince: { type: "integer" },
        hasMore: { type: "boolean" },
      }),
      HistoryPage: revisionOf({
        changes: { type: "array", items: { $ref: "#/components/schemas/AdminChange" } },
        nextSince: { type: "integer" },
        hasMore: { type: "boolean" },
      }),
    },
  },
  paths: {
    "/health": getHead({
      tags: ["Service"], summary: "Service and database status",
      responses: jsonOk(revisionOf({ service: { type: "string" }, database: { type: "string" } }), "Service and database status"),
    }),
    "/catalogue": getHead({
      tags: ["Catalogue"], summary: "Category tree with grades, products and colours",
      parameters: [statusQuery],
      responses: jsonOk(revisionOf({
        categories: { type: "array", items: { $ref: "#/components/schemas/CatalogueNode" } },
        colours: { type: "array", items: { $ref: "#/components/schemas/Colour" } },
      }), "Catalogue tree"),
    }),
    "/categories": getHead({
      tags: ["Categories"], summary: "List categories", parameters: [statusQuery],
      responses: jsonOk(collection({ $ref: "#/components/schemas/Category" }), "All categories"),
    }),
    "/categories/{code}": getHead({
      tags: ["Categories"], summary: "One category (legacy codes and former names accepted)",
      parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }, statusQuery],
      responses: jsonOk(revisionOf({ item: { $ref: "#/components/schemas/Category" } }), "One category", NOT_FOUND_ERROR),
    }),
    "/grades": getHead({
      tags: ["Grades"], summary: "List grades", parameters: [statusQuery],
      responses: jsonOk(collection({ $ref: "#/components/schemas/Grade" }), "All grades"),
    }),
    "/grades/{code}": getHead({
      tags: ["Grades"], summary: "One grade (legacy codes and former names accepted)",
      parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }, statusQuery],
      responses: jsonOk(revisionOf({ item: { $ref: "#/components/schemas/Grade" } }), "One grade", NOT_FOUND_ERROR),
    }),
    "/products": getHead({
      tags: ["Products"], summary: "Product profiles with category/grade/size filters",
      parameters: [
        statusQuery,
        { name: "category", in: "query", required: false, schema: { type: "string" }, description: "Category code or alias; includes children." },
        { name: "grade", in: "query", required: false, schema: { type: "string" } },
        { name: "size", in: "query", required: false, schema: { type: "integer" }, description: "Size in inches, e.g. 9 or 6." },
      ],
      responses: jsonOk(collection({ $ref: "#/components/schemas/Product" }), "Product profiles"),
    }),
    "/products/{code}": getHead({
      tags: ["Products"], summary: "One product profile (legacy codes and former names accepted)",
      parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }, statusQuery],
      responses: jsonOk(revisionOf({ item: { $ref: "#/components/schemas/Product" } }), "One product profile", NOT_FOUND_ERROR),
    }),
    "/colours": getHead({
      tags: ["Colours"], summary: "List colours", parameters: [statusQuery],
      responses: jsonOk(collection({ $ref: "#/components/schemas/Colour" }), "All colours"),
    }),
    "/colours/{code}": getHead({
      tags: ["Colours"], summary: "One colour (legacy codes and former names accepted)",
      parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }, statusQuery],
      responses: jsonOk(revisionOf({ item: { $ref: "#/components/schemas/Colour" } }), "One colour", NOT_FOUND_ERROR),
    }),
    "/changes": getHead({
      tags: ["Changes"], summary: "Ordered field changes after a revision (never includes actor)",
      parameters: [
        { name: "since", in: "query", required: false, schema: { type: "integer", default: 0 } },
        { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 500, default: 100 } },
      ],
      responses: jsonOk({ $ref: "#/components/schemas/ChangesPage" }, "Change page"),
    }),
    "/openapi.json": getHead({
      tags: ["Service"], summary: "This OpenAPI document",
      responses: { "200": { description: "OpenAPI 3.1 JSON" }, "304": { description: "Not modified" } },
    }),
    ...adminPaths(),
  },
};

function adminPaths() {
  const security = [{ CloudflareAccess: [], CsrfToken: [] }, { DevAdmin: [], CsrfToken: [] }];
  const responses = (created: boolean) => ({
    [created ? "201" : "200"]: {
      description: created ? "Created; one revision bump and change_log entry" : "Updated; one revision bump and change_log entry",
      content: { "application/json": { schema: revisionOf({ item: {} }) } },
    },
    "400": errorResponse("Malformed JSON or validation failure (including `code` in PATCH)"),
    "401": errorResponse("Missing or invalid admin credential"),
    "403": errorResponse("CSRF token missing/invalid or cross-origin"),
    "404": errorResponse("Unknown entity code (PATCH)"),
    "409": errorResponse("Duplicate code/alias or stale version"),
    "422": errorResponse("Business rule violation (cycles, cross-category grade, invalid model_key)"),
    "500": errorResponse("Unexpected server error"),
    "503": errorResponse("Database unavailable (after authentication)"),
  });
  const entities = ["categories", "grades", "products", "colours"] as const;
  const paths: Record<string, unknown> = {};
  for (const entity of entities) {
    paths[`/admin/${entity}`] = {
      post: {
        tags: ["Admin"], summary: `Create a ${entity.slice(0, -1)}`, security,
        requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
        responses: responses(true),
      },
    };
    paths[`/admin/${entity}/{code}`] = {
      patch: {
        tags: ["Admin"], summary: `Patch a ${entity.slice(0, -1)} by immutable code; requires the current version`,
        security,
        parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
        responses: responses(false),
      },
    };
  }
  paths["/admin/csrf"] = {
    get: {
      tags: ["Admin"], summary: "Issue a double-submit CSRF token (sets the HttpOnly cookie)",
      security: [{ CloudflareAccess: [] }, { DevAdmin: [] }],
      responses: {
        "200": {
          description: "Token; send it back as X-Norstar-Csrf on writes",
          content: { "application/json": { schema: { type: "object", properties: { token: { type: "string" } } } } },
        },
        "401": errorResponse("Missing or invalid admin credential"),
        "503": errorResponse("Database unavailable"),
      },
    },
  };
  paths["/admin/changes"] = {
    get: {
      tags: ["Admin"], summary: "Change history including the verified actor",
      security,
      parameters: [
        { name: "since", in: "query", required: false, schema: { type: "integer", default: 0 } },
        { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 500, default: 100 } },
      ],
      responses: {
        "200": { description: "History page", content: { "application/json": { schema: { $ref: "#/components/schemas/HistoryPage" } } } },
        "401": errorResponse("Missing or invalid admin credential"),
        "503": errorResponse("Database unavailable"),
      },
    },
  };
  return paths;
}
