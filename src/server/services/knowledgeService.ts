import { KnowledgeDao, type DbExecutor } from "../dao/knowledgeDao";
import {
  displayName, toAdminChangeDto, toCategoryDto, toChangeDto, toColourDto, toGradeDto, toProductDto,
  type AdminChangeDto, type CategoryDto, type ChangeDto, type ColourDto, type EntityDto,
  type GradeDto, type ProductDto,
} from "../dto/mappers";
import type {
  AnyEntityRow, CatalogueSnapshot, CategoryRow, ColourRow, EntityType, GradeRow, ProductRow, StatusFilter,
} from "../domain/types";
import type {
  patchCategorySchema, patchColourSchema, patchGradeSchema, patchProductSchema,
  createCategorySchema, createColourSchema, createGradeSchema, createProductSchema,
} from "../dto/admin";
import { BusinessRuleError, ConflictError, NotFoundError } from "../errors";
import type { z } from "zod";

export { BusinessRuleError, ConflictError, NotFoundError } from "../errors";

export type CreateInput = {
  category: z.infer<typeof createCategorySchema>;
  grade: z.infer<typeof createGradeSchema>;
  product: z.infer<typeof createProductSchema>;
  colour: z.infer<typeof createColourSchema>;
};
export type PatchInput = {
  category: z.infer<typeof patchCategorySchema>;
  grade: z.infer<typeof patchGradeSchema>;
  product: z.infer<typeof patchProductSchema>;
  colour: z.infer<typeof patchColourSchema>;
};
export type WriteResult = { revision: number; item: EntityDto };

export interface ChangesPage<T extends ChangeDto> {
  revision: number;
  changes: T[];
  nextSince: number;
  hasMore: boolean;
}

export interface CatalogueTreeNode extends CategoryDto {
  grades: GradeDto[];
  products: ProductDto[];
  children: CatalogueTreeNode[];
}

interface ProductRefs {
  categoryId: string;
  gradeId: string | null;
  grade: { id: string; name: string; categoryId: string } | null;
}

export class KnowledgeService {
  constructor(private readonly dao: KnowledgeDao) {}

  // ---------------------------------------------------------------- reads

  async catalogue(db: DbExecutor, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    const matches = (row: { effective: boolean }) =>
      status === "all" || (status === "active" ? row.effective : !row.effective);
    const categories = snapshot.categories;
    const grades = snapshot.grades.filter(matches);
    const products = snapshot.products.filter(matches);
    const colours = snapshot.colours.filter(matches);
    const childrenByParent = new Map<string | null, CategoryRow[]>();
    for (const row of categories) {
      const list = childrenByParent.get(row.parent_id) ?? [];
      list.push(row);
      childrenByParent.set(row.parent_id, list);
    }
    // Build/prune with ancestor context: an item that matches the filter is
    // never lost because an ancestor did not match (e.g. status=inactive).
    const build = (parentId: string | null, seen: ReadonlySet<string>): CatalogueTreeNode[] => {
      const nodes: CatalogueTreeNode[] = [];
      for (const category of childrenByParent.get(parentId) ?? []) {
        if (seen.has(category.id)) continue; // cycle-safe
        const node: CatalogueTreeNode = {
          ...toCategoryDto(category),
          grades: grades.filter((g) => g.category_id === category.id).map((row) => toGradeDto(row)),
          products: products.filter((p) => p.category_id === category.id).map((row) => toProductDto(row)),
          children: build(category.id, new Set(seen).add(category.id)),
        };
        if (matches(category) || node.grades.length > 0 || node.products.length > 0 || node.children.length > 0) {
          nodes.push(node);
        }
      }
      return nodes;
    };
    return {
      revision: snapshot.revision,
      categories: build(null, new Set()),
      colours: colours.map((row) => toColourDto(row)),
    };
  }

  /**
   * Flat catalogue for the website adapter, always status=all.
   * `catalogueData(db): Promise<{revision, categories: CategoryDto[],
   *   grades: GradeDto[], products: ProductDto[], colours: ColourDto[]}>`
   * One repeatable-read read-only transaction, so `revision` matches the rows.
   */
  async catalogueData(db: DbExecutor): Promise<{
    revision: number;
    categories: CategoryDto[];
    grades: GradeDto[];
    products: ProductDto[];
    colours: ColourDto[];
  }> {
    const snapshot = await this.dao.snapshot(db);
    return {
      revision: snapshot.revision,
      categories: snapshot.categories.map((row) => toCategoryDto(row)),
      grades: snapshot.grades.map((row) => toGradeDto(row)),
      products: snapshot.products.map((row) => toProductDto(row)),
      colours: snapshot.colours.map((row) => toColourDto(row)),
    };
  }

  async listCategories(db: DbExecutor, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    return { revision: snapshot.revision, items: this.filterRows(snapshot.categories, status).map((row) => toCategoryDto(row)) };
  }

  async getCategory(db: DbExecutor, code: string, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    const { row, canonicalCode } = this.resolveRow(snapshot, "category", code);
    this.requireVisible(row, status);
    return { revision: snapshot.revision, item: toCategoryDto(row as CategoryRow, canonicalCode) };
  }

  async listGrades(db: DbExecutor, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    return { revision: snapshot.revision, items: this.filterRows(snapshot.grades, status).map((row) => toGradeDto(row)) };
  }

  async getGrade(db: DbExecutor, code: string, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    const { row, canonicalCode } = this.resolveRow(snapshot, "grade", code);
    this.requireVisible(row, status);
    return { revision: snapshot.revision, item: toGradeDto(row as GradeRow, canonicalCode) };
  }

  async listProducts(
    db: DbExecutor,
    filters: { category?: string; grade?: string; size?: number; status: StatusFilter },
  ) {
    const snapshot = await this.dao.snapshot(db);
    let rows = this.filterRows(snapshot.products, filters.status);
    if (filters.category !== undefined) {
      const ids = this.categoryIdsIncludingChildren(snapshot, filters.category);
      rows = rows.filter((p) => ids.has(p.category_id));
    }
    if (filters.grade !== undefined) {
      const grade = this.findByCodeOrAlias(snapshot.grades, filters.grade);
      rows = grade ? rows.filter((p) => p.grade_id === grade.id) : [];
    }
    if (filters.size !== undefined) rows = rows.filter((p) => p.size_inches === filters.size);
    return { revision: snapshot.revision, items: rows.map((row) => toProductDto(row)) };
  }

  async getProduct(db: DbExecutor, code: string, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    const { row, canonicalCode } = this.resolveRow(snapshot, "product", code);
    this.requireVisible(row, status);
    return { revision: snapshot.revision, item: toProductDto(row as ProductRow, canonicalCode) };
  }

  async listColours(db: DbExecutor, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    return { revision: snapshot.revision, items: this.filterRows(snapshot.colours, status).map((row) => toColourDto(row)) };
  }

  async getColour(db: DbExecutor, code: string, status: StatusFilter) {
    const snapshot = await this.dao.snapshot(db);
    const { row, canonicalCode } = this.resolveRow(snapshot, "colour", code);
    this.requireVisible(row, status);
    return { revision: snapshot.revision, item: toColourDto(row as ColourRow, canonicalCode) };
  }

  /** Public change feed: field changes only, never the actor. */
  async changes(db: DbExecutor, since: number, limit: number): Promise<ChangesPage<ChangeDto>> {
    const { rows, revision } = await this.dao.changesPage(db, since, limit + 1);
    return pageChanges(rows.map(toChangeDto), since, limit, revision);
  }

  /** Admin history: the same change log including the verified actor. */
  async listHistory(db: DbExecutor, since: number, limit: number): Promise<ChangesPage<AdminChangeDto>> {
    const { rows, revision } = await this.dao.changesPage(db, since, limit + 1);
    return pageChanges(rows.map(toAdminChangeDto), since, limit, revision);
  }

  async health(db: DbExecutor) {
    const revision = await this.dao.revision(db);
    return { service: "ok" as const, database: "ok" as const, revision };
  }

  // --------------------------------------------------------------- writes

  async create(db: DbExecutor, type: EntityType, input: CreateInput[EntityType], actor: string): Promise<WriteResult> {
    return this.withWriteErrorTranslation(async () => db.transaction(async (tx) => {
      const t = tx as unknown as DbExecutor;
      if (type === "category") await this.dao.lockHierarchy(t);
      const before = await this.dao.snapshotQueries(t);
      const body = input as CreateInput[typeof type];
      await this.assertCodeAvailable(t, before, type, body.code);
      let id: string;
      if (type === "category") {
        const category = input as CreateInput["category"];
        if (category.parentId && !await this.dao.categoryById(t, category.parentId)) {
          throw new BusinessRuleError("parentId does not reference an existing category");
        }
        const row = await this.dao.createCategory(t, {
          code: category.code, name: category.name, description: category.description ?? "",
          parentId: category.parentId ?? null, sortOrder: category.sortOrder ?? 0, status: category.status ?? "active",
        });
        id = row.id;
      } else if (type === "grade") {
        const grade = input as CreateInput["grade"];
        if (!await this.dao.categoryById(t, grade.categoryId)) {
          throw new BusinessRuleError("categoryId does not reference an existing category");
        }
        const row = await this.dao.createGrade(t, {
          code: grade.code, name: grade.name, categoryId: grade.categoryId,
          sortOrder: grade.sortOrder ?? 0, status: grade.status ?? "active",
        });
        id = row.id;
      } else if (type === "product") {
        const product = input as CreateInput["product"];
        const refs = await this.validateProductRefs(t, product.categoryId, product.gradeId ?? null);
        const name = product.nameOverride ?? (refs.grade ? `${refs.grade.name} Block` : null);
        if (!name) throw new BusinessRuleError("a product needs a nameOverride or a grade");
        const row = await this.dao.createProduct(t, {
          code: product.code, name, categoryId: refs.categoryId, gradeId: refs.gradeId,
          nameOverride: product.nameOverride ?? null, description: product.description ?? "",
          sizeInches: product.sizeInches ?? null, lengthMm: product.lengthMm ?? null,
          widthMm: product.widthMm ?? null, heightMm: product.heightMm ?? null,
          defaultColourHex: product.defaultColourHex ?? null, toneHex: product.toneHex ?? null,
          modelKey: product.modelKey, imagePath: product.imagePath, imageAlt: product.imageAlt,
          sortOrder: product.sortOrder ?? 0, status: product.status ?? "active",
        });
        id = row.id;
      } else {
        const colour = input as CreateInput["colour"];
        const row = await this.dao.createColour(t, {
          code: colour.code, name: colour.name, hex: colour.hex,
          sortOrder: colour.sortOrder ?? 0, status: colour.status ?? "active",
        });
        id = row.id;
      }
      const after = this.dtoById(await this.dao.snapshotQueries(t), type, id);
      const revision = await this.dao.recordChange(t, type, after.code, "created", null, after, actor);
      return { revision, item: after };
    }));
  }

  async patch(db: DbExecutor, type: EntityType, code: string, input: PatchInput[EntityType], actor: string): Promise<WriteResult> {
    return this.withWriteErrorTranslation(async () => db.transaction(async (tx) => {
      const t = tx as unknown as DbExecutor;
      if (type === "category") await this.dao.lockHierarchy(t);
      const beforeSnapshot = await this.dao.snapshotQueries(t);
      const rich = this.richByCode(beforeSnapshot, type, code);
      if (!rich) throw new NotFoundError(`${type} '${code}' not found`);
      const before = this.dtoById(beforeSnapshot, type, rich.id);

      if (type === "category") {
        const body = input as PatchInput["category"];
        const base = await this.dao.categoryById(t, rich.id, true);
        if (!base) throw new NotFoundError(`${type} '${code}' not found`);
        if (body.version !== base.version) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        if (body.parentId) {
          if (body.parentId === base.id) throw new BusinessRuleError("a category cannot be its own parent");
          if (!await this.dao.categoryById(t, body.parentId)) {
            throw new BusinessRuleError("parentId does not reference an existing category");
          }
          if (await this.dao.isDescendant(t, base.id, body.parentId)) {
            throw new BusinessRuleError("category parent would create a cycle");
          }
        }
        const updated = await this.dao.updateCategory(t, base.id, body.version, {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        });
        if (!updated) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        await this.maybeSaveFormerName(t, type, base.id, before.name, body.name);
      } else if (type === "grade") {
        const body = input as PatchInput["grade"];
        const base = await this.dao.gradeById(t, rich.id, true);
        if (!base) throw new NotFoundError(`${type} '${code}' not found`);
        if (body.version !== base.version) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        if (body.categoryId !== undefined) {
          if (!await this.dao.categoryById(t, body.categoryId)) {
            throw new BusinessRuleError("categoryId does not reference an existing category");
          }
          await this.assertNoProductsAcrossCategories(t, base.id, body.categoryId);
        }
        const updated = await this.dao.updateGrade(t, base.id, body.version, {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        });
        if (!updated) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        if (body.name !== undefined && body.name !== before.name) {
          // One former-name alias (idempotent), and every non-overridden
          // product display name follows the grade in the same transaction.
          await this.dao.addAlias(t, type, base.id, before.name, "former_name");
          await this.dao.syncGradeProductNames(t, base.id, body.name);
        }
      } else if (type === "product") {
        const body = input as PatchInput["product"];
        const base = await this.dao.productById(t, rich.id, true);
        if (!base) throw new NotFoundError(`${type} '${code}' not found`);
        if (body.version !== base.version) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        const categoryId = body.categoryId ?? base.categoryId;
        const gradeId = body.gradeId !== undefined ? body.gradeId : base.gradeId;
        const nameOverride = body.nameOverride !== undefined ? body.nameOverride : base.nameOverride;
        const refs = await this.validateProductRefs(t, categoryId, gradeId);
        const nextName = nameOverride ?? (refs.grade ? `${refs.grade.name} Block` : null);
        if (!nextName) throw new BusinessRuleError("a product needs a nameOverride or a grade");
        const updated = await this.dao.updateProduct(t, base.id, body.version, {
          name: nextName,
          ...(body.categoryId !== undefined ? { categoryId } : {}),
          ...(body.gradeId !== undefined ? { gradeId } : {}),
          ...(body.nameOverride !== undefined ? { nameOverride } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.sizeInches !== undefined ? { sizeInches: body.sizeInches } : {}),
          ...(body.lengthMm !== undefined ? { lengthMm: body.lengthMm } : {}),
          ...(body.widthMm !== undefined ? { widthMm: body.widthMm } : {}),
          ...(body.heightMm !== undefined ? { heightMm: body.heightMm } : {}),
          ...(body.defaultColourHex !== undefined ? { defaultColourHex: body.defaultColourHex } : {}),
          ...(body.toneHex !== undefined ? { toneHex: body.toneHex } : {}),
          ...(body.modelKey !== undefined ? { modelKey: body.modelKey } : {}),
          ...(body.imagePath !== undefined ? { imagePath: body.imagePath } : {}),
          ...(body.imageAlt !== undefined ? { imageAlt: body.imageAlt } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        });
        if (!updated) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        if (nextName !== before.name) await this.dao.addAlias(t, type, base.id, before.name, "former_name");
      } else {
        const body = input as PatchInput["colour"];
        const base = await this.dao.colourById(t, rich.id, true);
        if (!base) throw new NotFoundError(`${type} '${code}' not found`);
        if (body.version !== base.version) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        const updated = await this.dao.updateColour(t, base.id, body.version, {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.hex !== undefined ? { hex: body.hex } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        });
        if (!updated) throw new ConflictError("version mismatch; reload the item and retry", ["version"]);
        await this.maybeSaveFormerName(t, type, base.id, before.name, body.name);
      }

      const after = this.dtoById(await this.dao.snapshotQueries(t), type, rich.id);
      const revision = await this.dao.recordChange(t, type, after.code, "updated", before, after, actor);
      return { revision, item: after };
    }));
  }

  // -------------------------------------------------------------- helpers

  private filterRows<T extends { effective: boolean }>(rows: T[], status: StatusFilter): T[] {
    if (status === "all") return rows;
    return rows.filter((row) => status === "active" ? row.effective : !row.effective);
  }

  private requireVisible(row: AnyEntityRow, status: StatusFilter): void {
    if ((status === "active" && !row.effective) || (status === "inactive" && row.effective)) {
      throw new NotFoundError(`${row.code} is not visible with status=${status}`);
    }
  }

  private rowsOfType(snapshot: CatalogueSnapshot, type: EntityType): AnyEntityRow[] {
    return type === "category" ? snapshot.categories
      : type === "grade" ? snapshot.grades
        : type === "product" ? snapshot.products : snapshot.colours;
  }

  private richByCode(snapshot: CatalogueSnapshot, type: EntityType, code: string): AnyEntityRow | null {
    return this.rowsOfType(snapshot, type).find((row) => row.code === code) ?? null;
  }

  private findByCodeOrAlias<T extends AnyEntityRow>(rows: T[], code: string): T | undefined {
    return rows.find((row) => row.code === code || row.aliases.includes(code));
  }

  /** Direct codes win; aliases resolve to the current item with canonicalCode. */
  private resolveRow(
    snapshot: CatalogueSnapshot, type: EntityType, code: string,
  ): { row: AnyEntityRow; canonicalCode?: string } {
    const rows = this.rowsOfType(snapshot, type);
    const direct = rows.find((row) => row.code === code);
    if (direct) return { row: direct };
    const row = rows.find((candidate) => candidate.aliases.includes(code));
    if (!row) throw new NotFoundError(`${type} '${code}' not found`);
    return { row, canonicalCode: row.code };
  }

  private categoryIdsIncludingChildren(snapshot: CatalogueSnapshot, code: string): Set<string> {
    const root = this.findByCodeOrAlias(snapshot.categories, code);
    if (!root) return new Set();
    const ids = new Set<string>([root.id]);
    let frontier = [root.id];
    while (frontier.length) {
      const children = snapshot.categories.filter((c) => c.parent_id !== null && frontier.includes(c.parent_id));
      frontier = children.map((c) => c.id).filter((id) => !ids.has(id)); // cycle-safe
      for (const id of frontier) ids.add(id);
    }
    return ids;
  }

  private dtoById(snapshot: CatalogueSnapshot, type: EntityType, id: string): EntityDto {
    const row = this.rowsOfType(snapshot, type).find((r) => r.id === id);
    if (!row) throw new NotFoundError(`${type} vanished during write`);
    if (type === "category") return toCategoryDto(row as CategoryRow);
    if (type === "grade") return toGradeDto(row as GradeRow);
    if (type === "product") return toProductDto(row as ProductRow);
    return toColourDto(row as ColourRow);
  }

  private async maybeSaveFormerName(
    db: DbExecutor, type: EntityType, id: string, before: string, after: string | undefined,
  ): Promise<void> {
    if (after !== undefined && after !== before) await this.dao.addAlias(db, type, id, before, "former_name");
  }

  /** New canonical codes must not collide with existing codes or aliases. */
  private async assertCodeAvailable(
    db: DbExecutor, snapshot: CatalogueSnapshot, type: EntityType, code: string,
  ): Promise<void> {
    const rows = this.rowsOfType(snapshot, type);
    if (rows.some((row) => row.code === code)) {
      throw new ConflictError(`${type} code '${code}' already exists`, ["code"]);
    }
    if (rows.some((row) => row.aliases.includes(code))) {
      throw new ConflictError(`code '${code}' is already an alias of another ${type}`, ["code"]);
    }
  }

  private async validateProductRefs(db: DbExecutor, categoryId: string, gradeId: string | null): Promise<ProductRefs> {
    if (!await this.dao.categoryById(db, categoryId)) {
      throw new BusinessRuleError("categoryId does not reference an existing category");
    }
    if (!gradeId) return { categoryId, gradeId: null, grade: null };
    const grade = await this.dao.gradeById(db, gradeId);
    if (!grade) throw new BusinessRuleError("gradeId does not reference an existing grade");
    if (grade.categoryId !== categoryId) {
      throw new BusinessRuleError("a product's grade must belong to the product's category");
    }
    return { categoryId, gradeId, grade };
  }

  private async assertNoProductsAcrossCategories(db: DbExecutor, gradeId: string, newCategoryId: string): Promise<void> {
    const rows = await this.dao.productRows(db);
    const conflicted = rows.filter((p) => p.grade_id === gradeId && p.category_id !== newCategoryId);
    if (conflicted.length) {
      throw new BusinessRuleError(
        "moving this grade would leave its products with a grade from another category",
        conflicted.map((p) => p.code),
      );
    }
  }

  /**
   * Unique violations become 409, foreign-key/check violations 422; domain
   * errors pass through untouched and no SQL text ever reaches the client.
   */
  private async withWriteErrorTranslation<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof ConflictError || error instanceof BusinessRuleError || error instanceof NotFoundError) throw error;
      const code = pgErrorCode(error);
      if (code === "23505") throw new ConflictError("this write conflicts with existing data (duplicate code or alias)");
      if (code === "23503") throw new BusinessRuleError("this write references data that changed underneath it");
      if (code === "23514") throw new BusinessRuleError("this write violates a catalogue constraint");
      throw error;
    }
  }
}

function pgErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const code = error.code;
  return typeof code === "string" ? code : undefined;
}

function pageChanges<T extends ChangeDto>(rows: T[], since: number, limit: number, revision: number): ChangesPage<T> {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { revision, changes: page, nextSince: last?.revision ?? since, hasMore: rows.length > limit };
}
