import { describe, expect, it } from "vitest";
import { buildAdminCategoryTree, buildAdminSnapshot, changeToView } from "../src/server/services/adminView";
import { affectedProducts } from "../src/scripts/admin";
import type { CatalogueSnapshot, CategoryRow, GradeRow, ProductRow } from "../src/server/domain/types";

const base = {
  sort_order: 0,
  created_at: new Date("2026-01-01T00:00:00Z"),
  updated_at: new Date("2026-01-01T00:00:00Z"),
  version: 1,
  aliases: [] as string[],
};

function category(id: string, code: string, name: string, parentId: string | null = null, status: "active" | "inactive" = "active"): CategoryRow {
  return {
    ...base, id, code, name, status, effective: true,
    description: "", parent_id: parentId, parent_code: parentId ? "root" : null,
  };
}

function grade(id: string, code: string, name: string, categoryId: string, status: "active" | "inactive" = "active"): GradeRow {
  return { ...base, id, code, name, status, effective: true, category_id: categoryId, category_code: "root", category_name: "Root" };
}

function product(id: string, code: string, overrides: Partial<ProductRow> = {}): ProductRow {
  return {
    ...base, id, code, name: code, status: "active" as const, effective: true,
    category_id: "root", category_code: "root", category_name: "Root",
    grade_id: "g1", grade_code: "g1", grade_name: "Standard Grade",
    name_override: null, description: "", size_inches: 9,
    length_mm: 450, width_mm: 225, height_mm: 225,
    default_colour_hex: "#a3a3a3", tone_hex: null,
    model_key: "concrete", image_path: "/catalogue/block.webp", image_alt: "Block",
    ...overrides,
  };
}

const snapshot = (overrides: Partial<CatalogueSnapshot> = {}): CatalogueSnapshot => ({
  revision: 3,
  categories: [category("root", "root", "Root"), category("child", "child", "Child", "root")],
  grades: [grade("g1", "g1", "Standard Grade", "root")],
  products: [],
  colours: [],
  ...overrides,
});

describe("admin snapshot view", () => {
  it("keeps UUIDs and explains each hidden reason", () => {
    const view = buildAdminSnapshot(snapshot({
      products: [
        product("p1", "visible"),
        product("p2", "own-inactive", { status: "inactive", effective: false }),
        product("p3", "grade-inactive", { effective: false }),
        product("p4", "category-inactive", { category_id: "child", effective: false }),
      ],
      grades: [grade("g1", "g1", "Standard Grade", "root", "inactive")],
      categories: [category("root", "root", "Root"), category("child", "child", "Child", "root", "inactive")],
    }));
    const byCode = Object.fromEntries(view.products.map((p) => [p.code, p]));

    expect(view.products[0]?.id).toBe("p1");
    expect(byCode["visible"]?.hiddenReasons.map((r) => r.kind)).toEqual(["grade"]);
    expect(byCode["own-inactive"]?.hiddenReasons.map((r) => r.kind)).toEqual(["product", "grade"]);
    expect(byCode["grade-inactive"]?.hiddenReasons[0]?.label).toContain("Standard Grade");
    expect(byCode["category-inactive"]?.hiddenReasons.map((r) => r.kind)).toEqual(["grade", "category"]);
    expect(byCode["category-inactive"]?.hiddenReasons.find((r) => r.kind === "category")?.label).toContain("Child");
    expect(byCode["category-inactive"]?.effectiveStatus).toBe("inactive");
  });

  it("reports an inactive ancestor category as the parent-category reason", () => {
    const view = buildAdminSnapshot(snapshot({
      categories: [category("root", "root", "Root", null, "inactive"), category("child", "child", "Child", "root")],
      products: [product("p1", "deep", { category_id: "child", effective: false })],
    }));
    expect(view.products[0]?.hiddenReasons.map((r) => r.label)).toEqual([
      "Its parent category “Root” is inactive",
    ]);
  });

  it("uses the grade-based display name unless an override exists", () => {
    const view = buildAdminSnapshot(snapshot({
      products: [
        product("p1", "default-name"),
        product("p2", "overridden", { name_override: "Porous block" }),
      ],
    }));
    expect(view.products.map((p) => p.name)).toEqual(["Standard Grade Block", "Porous block"]);
  });

  it("keeps products without a grade visible when the category is active", () => {
    const view = buildAdminSnapshot(snapshot({
      products: [product("p1", "interlock", { grade_id: null, grade_code: null, grade_name: null, name_override: "Interlock block" })],
    }));
    expect(view.products[0]?.hiddenReasons).toEqual([]);
    expect(view.products[0]?.effectiveStatus).toBe("active");
  });
});

describe("category hierarchy", () => {
  const hierarchy = buildAdminSnapshot(snapshot({
    categories: [category("root", "root", "Root"), category("child", "child", "Child", "root")],
    grades: [
      grade("g1", "g1", "Standard Grade", "root"),
      grade("g2", "g2", "Porous Grade", "child"),
    ],
    products: [
      product("p1", "root-graded", { category_id: "root", grade_id: "g1" }),
      product("p2", "child-graded", { category_id: "child", grade_id: "g2" }),
      product("p3", "root-ungraded", { category_id: "root", grade_id: null, grade_code: null, grade_name: null, name_override: "Interlock" }),
      product("p4", "child-hidden", { category_id: "child", grade_id: "g2", status: "inactive", effective: false }),
    ],
  }));

  it("nests child categories and rolls their product counts up", () => {
    const [root] = buildAdminCategoryTree(hierarchy);
    expect(root?.children).toHaveLength(1);
    expect(root?.productCount).toBe(4);
    expect(root?.hiddenProductCount).toBe(1);
    expect(root?.children[0]?.productCount).toBe(2);
  });

  it("keeps grades with their own category and ungraded products separate", () => {
    const [root] = buildAdminCategoryTree(hierarchy);
    expect(root?.grades.map((group) => group.grade.code)).toEqual(["g1"]);
    expect(root?.grades[0]?.products.map((product) => product.code)).toEqual(["root-graded"]);
    expect(root?.ungradedProducts.map((product) => product.code)).toEqual(["root-ungraded"]);
    expect(root?.children[0]?.grades.map((group) => group.grade.code)).toEqual(["g2"]);
  });
});

describe("affected-product preview", () => {
  const data = {
    categories: [
      { id: "root", code: "root", name: "Root", parentId: null, status: "active" as const, effective: true },
      { id: "child", code: "child", name: "Child", parentId: "root", status: "active" as const, effective: true },
    ],
    grades: [
      { id: "g1", code: "g1", name: "Standard Grade", categoryId: "root", status: "active" as const, effective: true },
      { id: "g2", code: "g2", name: "Plus Grade", categoryId: "root", status: "active" as const, effective: true },
    ],
    products: [
      { id: "p1", code: "block-9", name: "Block", categoryId: "child", gradeId: "g1", nameOverride: null, status: "active" as const, effective: true },
      { id: "p2", code: "paver", name: "Paver", categoryId: "root", gradeId: null, nameOverride: "Paver", status: "active" as const, effective: true },
      { id: "p3", code: "off", name: "Off", categoryId: "root", gradeId: "g2", nameOverride: null, status: "inactive" as const, effective: false },
    ],
  };

  it("deactivating a category hides products in its whole subtree", () => {
    const flips = affectedProducts(data, new Map([["root", "inactive"]]));
    expect(flips.hidden.map((p) => p.code).sort()).toEqual(["block-9", "paver"]);
    expect(flips.shown).toEqual([]);
  });

  it("reactivating a category shows products but never own-inactive ones", () => {
    const inactiveRoot = {
      ...data,
      categories: data.categories.map((c) => (c.id === "root" ? { ...c, status: "inactive" as const } : c)),
    };
    const flips = affectedProducts(inactiveRoot, new Map([["root", "active"]]));
    expect(flips.shown.map((p) => p.code).sort()).toEqual(["block-9", "paver"]);
    expect(flips.hidden).toEqual([]);
  });

  it("deactivating a grade only affects products using that grade", () => {
    const flips = affectedProducts(data, new Map([["g2", "inactive"]]));
    expect(flips.hidden).toEqual([]);
    expect(flips.shown).toEqual([]);
    const gradeOne = affectedProducts(data, new Map([["g1", "inactive"]]));
    expect(gradeOne.hidden.map((p) => p.code)).toEqual(["block-9"]);
  });

  it("moving a category under an inactive parent hides its subtree", () => {
    const withInactive = {
      ...data,
      categories: [...data.categories, { id: "dead", code: "dead", name: "Dead", parentId: null, status: "inactive" as const, effective: false }],
    };
    const flips = affectedProducts(withInactive, undefined, new Map([["child", "dead"]]));
    expect(flips.hidden.map((p) => p.code)).toEqual(["block-9"]);
    expect(flips.shown).toEqual([]);
  });
});

describe("history change view", () => {
  it("keeps the actor and diffs only changed fields", () => {
    const view = changeToView({
      revision: 7,
      entityType: "grade",
      entityCode: "industrial",
      action: "updated",
      createdAt: "2026-12-17T10:00:00.000Z",
      actor: "editor@norstarbf.com",
      before: { name: "Industrial Grade", status: "active", nameOverride: null },
      after: { name: "Premium Grade", status: "active", nameOverride: null },
    });
    expect(view.actor).toBe("editor@norstarbf.com");
    expect(view.fields).toEqual([{ field: "name", before: "Industrial Grade", after: "Premium Grade" }]);
  });

  it("shows null as an empty marker and full created payloads", () => {
    const view = changeToView({
      revision: 8,
      entityType: "product",
      entityCode: "paver",
      action: "created",
      createdAt: "2026-12-17T10:00:00.000Z",
      actor: "editor@norstarbf.com",
      before: null,
      after: { name: "Paver", toneHex: null },
    });
    // A created row renders every initial field as (empty) → value.
    expect(view.fields).toEqual([{ field: "name", before: "—", after: "Paver" }]);
    expect(view.after).toEqual({ name: "Paver", toneHex: null });
  });
});
