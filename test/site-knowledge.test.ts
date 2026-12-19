import { describe, expect, it } from "vitest";
import { fallbackKnowledge, knowledgeFromDtos, type KnowledgeCatalogue } from "../src/knowledge/site";
import { isLive, tilesFor } from "../src/data/products";

describe("website knowledge adapter", () => {
  it("preserves the existing site categories, families and product ids", () => {
    const knowledge = fallbackKnowledge();
    expect(knowledge.products).toHaveLength(16);
    const liveCategories = knowledge.categories.filter((category) => category.enabled);
    expect(knowledge.products.filter((product) => isLive(product, liveCategories))).toHaveLength(8);
    expect(tilesFor("hollow", knowledge.products, liveCategories).map((product) => product.id)).toEqual([
      "stone-dust-9inch",
      "plus-9inch",
      "hollow-9inch",
    ]);
    expect(tilesFor("porous", knowledge.products, liveCategories)[0]?.id).toBe("lebanese-9inch");
    expect(knowledge.families.map((family) => family.id)).toEqual([
      "stone-dust",
      "plus-grade",
      "hollow",
      "Porous",
      "interlock",
      "paver",
    ]);
    expect(knowledge.products.find((product) => product.id === "stone-dust-9inch")).toMatchObject({
      type: "concrete",
      category: "hollow",
      family: "stone-dust",
      name: "Industrial Grade Block",
      dimensions: { l: 450, w: 225, h: 225 },
      image: "/catalogue/stone-dust-9inch.webp",
    });
  });

  it("maps renamed grades to product and enquiry labels without changing ids", () => {
    const catalogue: KnowledgeCatalogue = {
      revision: 4,
      categories: [
        { code: "hollow-porous", name: "Hollow and Porous Blocks", description: "", parentCode: null, sortOrder: 10, status: "active", effectiveStatus: "active" },
        { code: "hollow", name: "Hollow", description: "", parentCode: "hollow-porous", sortOrder: 10, status: "active", effectiveStatus: "active" },
      ],
      grades: [
        { code: "industrial", name: "Premium Grade", category: { code: "hollow", name: "Hollow" }, sortOrder: 10, status: "active", effectiveStatus: "active" },
      ],
      products: [
        { code: "stone-dust-9inch", name: "Premium Grade Block", description: "", sizeInches: 9, category: { code: "hollow", name: "Hollow" }, grade: { code: "industrial", name: "Premium Grade" }, dimensionsMm: { length: 450, width: 225, height: 225 }, defaultColourHex: null, toneHex: null, modelKey: "concrete", imagePath: "/catalogue/stone-dust-9inch.webp", imageAlt: "Block", sortOrder: 10, status: "active", effectiveStatus: "active" },
        { code: "stone-dust-6inch", name: "Premium Grade Block", description: "", sizeInches: 6, category: { code: "hollow", name: "Hollow" }, grade: { code: "industrial", name: "Premium Grade" }, dimensionsMm: { length: 450, width: 150, height: 225 }, defaultColourHex: null, toneHex: null, modelKey: "concrete", imagePath: "/catalogue/stone-dust-6inch.webp", imageAlt: "Block", sortOrder: 10, status: "active", effectiveStatus: "active" },
      ],
      colours: [],
    };
    const knowledge = knowledgeFromDtos(catalogue);
    expect(knowledge.revision).toBe(4);
    expect(knowledge.products.map((product) => product.name)).toEqual(["Premium Grade Block", "Premium Grade Block"]);
    expect(knowledge.products.map((product) => product.id)).toEqual(["stone-dust-9inch", "stone-dust-6inch"]);
    expect(knowledge.families).toEqual([{ id: "stone-dust", label: "Premium grade hollow blocks" }]);
  });

  it("keeps effectively inactive products out of the live range", () => {
    const knowledge = fallbackKnowledge();
    const product = knowledge.products.find((item) => item.id === "interlock-block")!;
    expect(isLive(product, knowledge.categories.filter((category) => category.enabled))).toBe(false);
    expect(product.enabled).toBe(false);
  });
});
