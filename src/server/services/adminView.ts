/** Read models for the /admin screens. Service-layer only: every function
 * goes through KnowledgeDao / KnowledgeService, never raw SQL in pages. */
import { KnowledgeDao } from "../dao/knowledgeDao";
import { DatabaseUnavailableError, getDatabase, type KnowledgeLocals } from "../db/client";
import { KnowledgeService } from "./knowledgeService";
import { displayName } from "../dto/mappers";
import type { AdminChangeDto } from "../dto/mappers";
import type {
  CatalogueSnapshot, CategoryRow, EntityType, GradeRow, ProductRow, Status,
} from "../domain/types";

export interface HiddenReason {
  kind: "product" | "grade" | "category";
  code: string;
  label: string;
}

export interface AdminCategoryView {
  id: string;
  code: string;
  name: string;
  description: string;
  parentId: string | null;
  parentCode: string | null;
  parentName: string | null;
  sortOrder: number;
  status: Status;
  effectiveStatus: Status;
  version: number;
}

export interface AdminGradeView {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  sortOrder: number;
  status: Status;
  effectiveStatus: Status;
  version: number;
}

export interface AdminProductView {
  id: string;
  code: string;
  name: string;
  nameOverride: string | null;
  description: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  gradeId: string | null;
  gradeCode: string | null;
  gradeName: string | null;
  sizeInches: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  defaultColourHex: string | null;
  toneHex: string | null;
  modelKey: string;
  imagePath: string;
  imageAlt: string;
  aliases: string[];
  sortOrder: number;
  status: Status;
  effectiveStatus: Status;
  version: number;
  hiddenReasons: HiddenReason[];
}

export interface AdminColourView {
  id: string;
  code: string;
  name: string;
  hex: string;
  sortOrder: number;
  status: Status;
  version: number;
}

export interface AdminSnapshotView {
  revision: number;
  categories: AdminCategoryView[];
  grades: AdminGradeView[];
  products: AdminProductView[];
  colours: AdminColourView[];
}

export interface DiffField {
  field: string;
  before: string;
  after: string;
}

export interface AdminChangeView {
  revision: number;
  entityType: EntityType;
  entityCode: string;
  action: string;
  actor: string;
  createdAt: string;
  fields: DiffField[];
  after: unknown;
}

export interface AdminHistoryView {
  revision: number;
  changes: AdminChangeView[];
  nextSince: number;
  hasMore: boolean;
}

/** True when the knowledge database cannot be reached (render a 503 notice). */
export function isDbOutage(error: unknown): boolean {
  return error instanceof DatabaseUnavailableError;
}

const toStatus = (effective: boolean): Status => (effective ? "active" : "inactive");

/** Full snapshot for the admin screens, with UUIDs and hidden reasons. */
export async function getAdminSnapshot(locals: unknown): Promise<AdminSnapshotView> {
  const db = await getDatabase((locals ?? {}) as KnowledgeLocals);
  const snapshot: CatalogueSnapshot = await new KnowledgeDao().snapshot(db);
  return buildAdminSnapshot(snapshot);
}

/** Pure mapping, exported for tests. */
export function buildAdminSnapshot(snapshot: CatalogueSnapshot): AdminSnapshotView {
  const categoriesById = new Map(snapshot.categories.map((c) => [c.id, c]));

  const categoryChain = (categoryId: string): CategoryRow[] => {
    const chain: CategoryRow[] = [];
    const seen = new Set<string>();
    let current = categoriesById.get(categoryId);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.push(current);
      current = current.parent_id ? categoriesById.get(current.parent_id) : undefined;
    }
    return chain;
  };

  const gradesById = new Map(snapshot.grades.map((g) => [g.id, g]));

  const hiddenReasons = (product: ProductRow): HiddenReason[] => {
    const reasons: HiddenReason[] = [];
    if (product.status === "inactive") {
      reasons.push({ kind: "product", code: product.code, label: "The product itself is inactive" });
    }
    const grade = product.grade_id ? gradesById.get(product.grade_id) : undefined;
    if (grade && grade.status === "inactive") {
      reasons.push({ kind: "grade", code: grade.code, label: `Its grade “${grade.name}” is inactive` });
    }
    const chain = categoryChain(product.category_id);
    chain.forEach((category, depth) => {
      if (category.status !== "active") {
        reasons.push({
          kind: "category",
          code: category.code,
          label: depth === 0
            ? `Its category “${category.name}” is inactive`
            : `Its parent category “${category.name}” is inactive`,
        });
      }
    });
    return reasons;
  };

  return {
    revision: snapshot.revision,
    categories: snapshot.categories.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      parentId: row.parent_id,
      parentCode: row.parent_code,
      parentName: row.parent_code
        ? categoriesById.get(row.parent_id ?? "")?.name ?? null
        : null,
      sortOrder: row.sort_order,
      status: row.status,
      effectiveStatus: toStatus(row.effective),
      version: row.version,
    })),
    grades: snapshot.grades.map((row: GradeRow) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      categoryId: row.category_id,
      categoryCode: row.category_code,
      categoryName: row.category_name,
      sortOrder: row.sort_order,
      status: row.status,
      effectiveStatus: toStatus(row.effective),
      version: row.version,
    })),
    products: snapshot.products.map((row: ProductRow) => ({
      id: row.id,
      code: row.code,
      name: displayName(row),
      nameOverride: row.name_override,
      description: row.description,
      categoryId: row.category_id,
      categoryCode: row.category_code,
      categoryName: row.category_name,
      gradeId: row.grade_id,
      gradeCode: row.grade_code,
      gradeName: row.grade_name,
      sizeInches: row.size_inches,
      lengthMm: row.length_mm,
      widthMm: row.width_mm,
      heightMm: row.height_mm,
      defaultColourHex: row.default_colour_hex,
      toneHex: row.tone_hex,
      modelKey: row.model_key,
      imagePath: row.image_path,
      imageAlt: row.image_alt,
      aliases: row.aliases,
      sortOrder: row.sort_order,
      status: row.status,
      effectiveStatus: toStatus(row.effective),
      version: row.version,
      hiddenReasons: hiddenReasons(row),
    })),
    colours: snapshot.colours.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      hex: row.hex,
      sortOrder: row.sort_order,
      status: row.status,
      version: row.version,
    })),
  };
}

export interface AdminGradeGroup {
  grade: AdminGradeView;
  products: AdminProductView[];
  productCount: number;
}

export interface AdminCategoryNode {
  category: AdminCategoryView;
  children: AdminCategoryNode[];
  grades: AdminGradeGroup[];
  ungradedProducts: AdminProductView[];
  productCount: number;
  hiddenProductCount: number;
}

/** Category → grade → product tree for the admin hierarchy views. */
export function buildAdminCategoryTree(snapshot: AdminSnapshotView): AdminCategoryNode[] {
  const byId = new Map(snapshot.categories.map((category) => [category.id, category]));

  const build = (category: AdminCategoryView, ancestors: Set<string>): AdminCategoryNode => {
    const nextAncestors = new Set(ancestors).add(category.id);
    const grades = snapshot.grades
      .filter((grade) => grade.categoryId === category.id)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((grade) => {
        const products = snapshot.products
          .filter((product) => product.gradeId === grade.id && product.categoryId === category.id)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        return { grade, products, productCount: products.length };
      });
    const ungradedProducts = snapshot.products
      .filter((product) => product.categoryId === category.id && product.gradeId === null)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const children = snapshot.categories
      .filter((child) => child.parentId === category.id && !nextAncestors.has(child.id))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((child) => build(child, nextAncestors));
    const ownProducts = [...grades.flatMap((group) => group.products), ...ungradedProducts];
    return {
      category,
      children,
      grades,
      ungradedProducts,
      productCount: ownProducts.length + children.reduce((total, child) => total + child.productCount, 0),
      hiddenProductCount: ownProducts.filter((product) => product.effectiveStatus !== 'active').length
        + children.reduce((total, child) => total + child.hiddenProductCount, 0),
    };
  };

  return snapshot.categories
    .filter((category) => !category.parentId || !byId.has(category.parentId))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((category) => build(category, new Set()));
}

/** Admin history (with actor) straight from KnowledgeService.listHistory. */
export async function getAdminHistory(
  locals: unknown,
  since: number,
  limit: number,
): Promise<AdminHistoryView> {
  const db = await getDatabase((locals ?? {}) as KnowledgeLocals);
  const service = new KnowledgeService(new KnowledgeDao());
  const page = await service.listHistory(db, since, limit);
  return {
    revision: page.revision,
    nextSince: page.nextSince,
    hasMore: page.hasMore,
    changes: page.changes.map(changeToView),
  };
}

const FIELD_ORDER = [
  "name", "nameOverride", "description", "parentId", "categoryId", "gradeId",
  "sizeInches", "lengthMm", "widthMm", "heightMm", "defaultColourHex", "toneHex",
  "modelKey", "imagePath", "imageAlt", "hex", "sortOrder", "status", "version",
];

const formatDiffValue = (value: unknown): string => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value === "" ? "(empty)" : value;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Field-level before → after for one change, ready to render. */
export function changeToView(change: AdminChangeDto): AdminChangeView {
  const before = isPlainObject(change.before) ? change.before : {};
  const after = isPlainObject(change.after) ? change.after : {};
  const keys = new Set<string>([...Object.keys(before), ...Object.keys(after)]);
  const ordered = [
    ...FIELD_ORDER.filter((key) => keys.has(key)),
    ...[...keys].filter((key) => !FIELD_ORDER.includes(key)).sort(),
  ];
  const fields: DiffField[] = [];
  for (const key of ordered) {
    const beforeValue = key in before ? before[key] : undefined;
    const afterValue = key in after ? after[key] : undefined;
    if (JSON.stringify(beforeValue ?? null) !== JSON.stringify(afterValue ?? null)) {
      fields.push({ field: key, before: formatDiffValue(beforeValue), after: formatDiffValue(afterValue) });
    }
  }
  return {
    revision: change.revision,
    entityType: change.entityType as EntityType,
    entityCode: change.entityCode,
    action: change.action,
    actor: change.actor,
    createdAt: change.createdAt,
    fields,
    after: change.after,
  };
}

/** JSON for <script type="application/json"> embedding, script-tag safe. */
export function adminJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
