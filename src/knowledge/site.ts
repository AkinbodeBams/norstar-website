// Maps the PostgreSQL catalogue to the website's existing product/category
// shape. The committed fallback is the same data, so builds and outages do not
// need a database. Nothing here invents product details.
import fallback from "./fallback.json";
import { modelKeySchema, type ModelKey } from "./model-registry";
import type { Dims, Product } from "../data/products";

export interface KnowledgeCategoryDto {
  code: string;
  name: string;
  description: string;
  parentCode: string | null;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
}

export interface KnowledgeGradeDto {
  code: string;
  name: string;
  category: { code: string; name: string };
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
}

export interface KnowledgeProductDto {
  code: string;
  name: string;
  description: string;
  sizeInches: number | null;
  category: { code: string; name: string };
  grade: { code: string; name: string } | null;
  dimensionsMm: { length: number | null; width: number | null; height: number | null } | null;
  defaultColourHex: string | null;
  toneHex: string | null;
  modelKey: string;
  imagePath: string;
  imageAlt: string;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
}

export interface KnowledgeColourDto {
  code: string;
  name: string;
  hex: string;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
}

export interface KnowledgeCatalogue {
  revision: number;
  categories: KnowledgeCategoryDto[];
  grades: KnowledgeGradeDto[];
  products: KnowledgeProductDto[];
  colours: KnowledgeColourDto[];
}

export interface SiteKnowledge {
  revision: number;
  /** Where the data came from on this request. */
  source: "database" | "last-good" | "fallback";
  categories: { id: string; label: string; blurb: string; enabled: boolean }[];
  groups: { id: string; label: string; category: string }[];
  families: { id: string; label: string }[];
  products: Product[];
  colours: { hex: string; name: string }[];
}

type FallbackSeed = {
  categories: { code: string; name: string; description: string; parentCode: string | null; sortOrder: number; status: string }[];
  grades: { code: string; name: string; categoryCode: string; sortOrder: number; status: string; formerNames: string[] }[];
  products: {
    code: string; categoryCode: string; gradeCode: string | null; nameOverride: string | null; description: string;
    sizeInches: number | null; lengthMm: number | null; widthMm: number | null; heightMm: number | null;
    defaultColourHex: string | null; toneHex: string | null; modelKey: string; imagePath: string; imageAlt: string;
    sortOrder: number; status: string; legacyCodes: string[];
  }[];
  colours: { code: string; name: string; hex: string; sortOrder: number; status: string }[];
};

const seed = fallback as FallbackSeed;

const ROOT_MAP: Record<string, string> = { "hollow-porous": "hollow", hollow: "hollow", porous: "hollow" };

function siteCategoryOf(code: string): string {
  return ROOT_MAP[code] ?? code;
}

function sentenceCase(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function siteGroupOf(category: { code: string; name: string }, parentCode: string | null) {
  return {
    id: category.code,
    label: category.name,
    category: siteCategoryOf(parentCode ?? category.code),
  };
}

function familyOf(product: { categoryCode: string; gradeCode: string | null }, grade?: { code: string; name: string }) {
  if (grade?.code === "industrial") return { id: "stone-dust", label: `${sentenceCase(grade.name.toLowerCase())} hollow blocks` };
  if (grade?.code === "plus") return { id: "plus-grade", label: `${sentenceCase(grade.name.toLowerCase())} hollow blocks` };
  if (grade?.code === "standard") return { id: "hollow", label: `${sentenceCase(grade.name.toLowerCase())} hollow blocks` };
  if (grade?.code === "porous-standard") return { id: "Porous", label: "Porous blocks" };
  if (product.categoryCode === "interlocking") return { id: "interlock", label: "Interlocking" };
  return { id: "paver", label: "Square pavers" };
}

function productFromDto(row: KnowledgeProductDto, grades: KnowledgeGradeDto[]): { product: Product; familyLabel: string } | null {
  const key = modelKeySchema.safeParse(row.modelKey);
  if (!key.success) return null;
  const type: ModelKey = key.data;
  const grade = row.grade ? grades.find((candidate) => candidate.code === row.grade?.code) : undefined;
  const dims: Dims | null = row.dimensionsMm ? {
    l: row.dimensionsMm.length ?? 0,
    w: row.dimensionsMm.width ?? 0,
    h: row.dimensionsMm.height ?? 0,
  } : null;
  const size = row.sizeInches === 9 ? "9 inch" : row.sizeInches === 6 ? "6 inch" : undefined;
  const family = familyOf({ categoryCode: row.category.code, gradeCode: row.grade?.code ?? null }, grade);
  const product: Product = {
    id: row.code,
    type,
    category: siteCategoryOf(row.category.code),
    group: row.category.code,
    grade: grade?.code ?? (row.category.code === "interlocking" ? "interlock" : "paver"),
    order: row.sortOrder,
    family: family.id,
    name: row.name,
    ...(size ? { size } : {}),
    form: row.description,
    ...(row.defaultColourHex ? { colour: row.defaultColourHex } : {}),
    ...(row.toneHex ? { tone: row.toneHex } : {}),
    ...(dims && dims.l > 0 && dims.w > 0 && dims.h > 0 ? { dimensions: dims } : {}),
    image: row.imagePath,
    alt: row.imageAlt,
    enabled: row.effectiveStatus === "active",
  };
  return { product, familyLabel: family.label };
}

function familiesFrom(products: { family: string; label: string }[]): { id: string; label: string }[] {
  const families = new Map<string, string>();
  for (const entry of products) if (!families.has(entry.family)) families.set(entry.family, entry.label);
  return [...families].map(([id, label]) => ({ id, label }));
}

function build(catalogue: KnowledgeCatalogue): SiteKnowledge {
  const rootCategories = catalogue.categories.filter((c) => c.parentCode === null);
  const rootSites = rootCategories.map((category) => ({
    id: siteCategoryOf(category.code),
    label: category.name,
    blurb: category.description,
    enabled: category.effectiveStatus === "active",
  }));
  const groups: SiteKnowledge["groups"] = [];
  for (const category of catalogue.categories) {
    if (category.parentCode === null) {
      groups.push(siteGroupOf(category, null));
      continue;
    }
    groups.push(siteGroupOf(category, category.parentCode));
  }
  const mapped = catalogue.products
    .map((row) => productFromDto(row, catalogue.grades))
    .filter((entry): entry is { product: Product; familyLabel: string } => entry !== null);
  const products = mapped.map((entry) => entry.product);
  return {
    revision: catalogue.revision,
    source: "fallback",
    categories: rootSites,
    groups,
    families: familiesFrom(mapped.map((entry) => ({ family: entry.product.family, label: entry.familyLabel }))),
    products,
    colours: catalogue.colours.map((c) => ({ hex: c.hex, name: c.name })),
  };
}

export function knowledgeFromDtos(catalogue: KnowledgeCatalogue): SiteKnowledge {
  const knowledge = build(catalogue);
  return { ...knowledge, source: "database" };
}

export function fallbackKnowledge(): SiteKnowledge {
  const catalogue: KnowledgeCatalogue = {
    revision: 0,
    categories: seed.categories.map((row) => ({
      code: row.code,
      name: row.name,
      description: row.description,
      parentCode: row.parentCode,
      sortOrder: row.sortOrder,
      status: row.status as KnowledgeCategoryDto["status"],
      effectiveStatus: row.status === "active" ? "active" : "inactive",
    })),
    grades: seed.grades.map((row) => {
      const category = seed.categories.find((c) => c.code === row.categoryCode)!;
      const active = row.status === "active" && category.status === "active";
      return {
        code: row.code,
        name: row.name,
        category: { code: category.code, name: category.name },
        sortOrder: row.sortOrder,
        status: row.status as KnowledgeGradeDto["status"],
        effectiveStatus: active ? "active" : "inactive",
      };
    }),
    products: seed.products.map((row) => {
      const category = seed.categories.find((c) => c.code === row.categoryCode)!;
      const gradeSeed = row.gradeCode ? seed.grades.find((g) => g.code === row.gradeCode) : undefined;
      const grade = gradeSeed ? seed.categories.find((c) => c.code === gradeSeed.categoryCode)! : undefined;
      const active = row.status === "active"
        && category.status === "active"
        && (!gradeSeed || gradeSeed.status === "active")
        && (!grade || grade.status === "active");
      return {
        code: row.code,
        name: row.nameOverride ?? (gradeSeed ? `${gradeSeed.name} Block` : row.nameOverride ?? row.code),
        description: row.description,
        sizeInches: row.sizeInches,
        category: { code: category.code, name: category.name },
        grade: gradeSeed ? { code: gradeSeed.code, name: gradeSeed.name } : null,
        dimensionsMm: row.lengthMm === null && row.widthMm === null && row.heightMm === null ? null : {
          length: row.lengthMm,
          width: row.widthMm,
          height: row.heightMm,
        },
        defaultColourHex: row.defaultColourHex,
        toneHex: row.toneHex,
        modelKey: row.modelKey,
        imagePath: row.imagePath,
        imageAlt: row.imageAlt,
        sortOrder: row.sortOrder,
        status: row.status as KnowledgeProductDto["status"],
        effectiveStatus: active ? "active" : "inactive",
      };
    }),
    colours: seed.colours.map((row) => ({
      code: row.code,
      name: row.name,
      hex: row.hex,
      sortOrder: row.sortOrder,
      status: row.status as KnowledgeColourDto["status"],
      effectiveStatus: row.status === "active" ? "active" : "inactive",
    })),
  };
  return build(catalogue);
}
