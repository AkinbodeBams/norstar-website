import { and, eq, sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  aliases, categories, changeLog, colours, grades, knowledgeState, products,
} from "../db/schema";
import { ConflictError } from "../errors";
import type {
  AdminChangeRow, CatalogueSnapshot, CategoryRow, ColourRow, EntityType, GradeRow, ProductRow,
} from "../domain/types";

export type DbExecutor = Pick<
  NodePgDatabase<Record<string, never>>,
  "select" | "insert" | "update" | "execute" | "transaction"
>;

type ExecuteResult = Awaited<ReturnType<DbExecutor["execute"]>>;

function rows<T>(result: ExecuteResult): T[] {
  return result.rows as T[];
}

/** Advisory key serialising category hierarchy mutations against cycle races. */
const HIERARCHY_LOCK_KEY = 727272001;

// Cycle-safe: depth is bounded, and hierarchy mutations are serialised anyway.
const categoryTree = sql`
  with recursive category_tree as (
    select c.id, c.status = 'active' as effective, 0 as depth
    from categories c where c.parent_id is null
    union all
    select c.id, ct.effective and c.status = 'active', ct.depth + 1
    from categories c join category_tree ct on c.parent_id = ct.id
    where ct.depth < 64
  )
`;

function aliasJson(type: EntityType, id: SQL) {
  return sql`coalesce((
    select json_agg(a.alias order by a.alias) from aliases a
    where a.entity_type = ${type} and a.entity_id = ${id}
  ), '[]'::json)`;
}

export class KnowledgeDao {
  async revision(db: DbExecutor): Promise<number> {
    const result = await db.execute(sql`select revision from knowledge_state where id = true`);
    const revision = result.rows[0]?.revision;
    if (typeof revision === "number") return revision;
    if (typeof revision === "string" && revision !== "" && Number.isFinite(Number(revision))) return Number(revision);
    return 0;
  }

  async categoryRows(db: DbExecutor): Promise<CategoryRow[]> {
    const result = await db.execute(sql`
      ${categoryTree}
      select c.id, c.code, c.name, c.description, c.parent_id,
        parent.code as parent_code, c.sort_order, c.status,
        c.created_at, c.updated_at, c.version, ct.effective,
        ${aliasJson("category", sql`c.id`)} as aliases
      from categories c
      join category_tree ct on ct.id = c.id
      left join categories parent on parent.id = c.parent_id
      order by c.sort_order, c.name, c.code
    `);
    return rows<CategoryRow>(result);
  }

  async gradeRows(db: DbExecutor): Promise<GradeRow[]> {
    const result = await db.execute(sql`
      ${categoryTree}
      select g.id, g.code, g.name, g.category_id, c.code as category_code,
        c.name as category_name, g.sort_order, g.status,
        g.created_at, g.updated_at, g.version,
        (ct.effective and g.status = 'active') as effective,
        ${aliasJson("grade", sql`g.id`)} as aliases
      from grades g
      join categories c on c.id = g.category_id
      join category_tree ct on ct.id = c.id
      order by g.sort_order, g.name, g.code
    `);
    return rows<GradeRow>(result);
  }

  async productRows(db: DbExecutor): Promise<ProductRow[]> {
    const result = await db.execute(sql`
      ${categoryTree}
      select p.id, p.code, p.name, p.category_id, c.code as category_code,
        c.name as category_name, p.grade_id, g.code as grade_code,
        g.name as grade_name, p.name_override, p.description,
        p.size_inches, p.length_mm, p.width_mm, p.height_mm,
        p.default_colour_hex, p.tone_hex, p.model_key, p.image_path, p.image_alt,
        p.sort_order, p.status,
        p.created_at, p.updated_at, p.version,
        (ct.effective and p.status = 'active' and (g.id is null or g.status = 'active')) as effective,
        ${aliasJson("product", sql`p.id`)} as aliases
      from products p
      join categories c on c.id = p.category_id
      join category_tree ct on ct.id = c.id
      left join grades g on g.id = p.grade_id
      order by p.sort_order, coalesce(p.name_override, g.name || ' Block', p.name), p.code
    `);
    return rows<ProductRow>(result);
  }

  async colourRows(db: DbExecutor): Promise<ColourRow[]> {
    const result = await db.execute(sql`
      select c.id, c.code, c.name, c.hex, c.sort_order, c.status,
        c.created_at, c.updated_at, c.version, c.status = 'active' as effective,
        ${aliasJson("colour", sql`c.id`)} as aliases
      from colours c order by c.sort_order, c.name, c.code
    `);
    return rows<ColourRow>(result);
  }

  /**
   * Multi-query snapshot inside one repeatable-read read-only transaction, so
   * the returned revision always describes exactly the returned rows.
   */
  async snapshot(db: DbExecutor): Promise<CatalogueSnapshot> {
    await db.execute(sql`begin isolation level repeatable read read only`);
    try {
      const snapshot = await this.snapshotQueries(db);
      await db.execute(sql`commit`);
      return snapshot;
    } catch (error) {
      await db.execute(sql`rollback`);
      throw error;
    }
  }

  /** Snapshot inside an existing (e.g. write) transaction; no new isolation. */
  async snapshotQueries(db: DbExecutor): Promise<CatalogueSnapshot> {
    const revision = await this.revision(db);
    // One pg client per request; sequential queries avoid pg's deprecated
    // "query while executing" queueing behaviour and work in Workers.
    const categoryRows = await this.categoryRows(db);
    const gradeRows = await this.gradeRows(db);
    const productRows = await this.productRows(db);
    const colourRows = await this.colourRows(db);
    return { revision, categories: categoryRows, grades: gradeRows, products: productRows, colours: colourRows };
  }

  /** Change page and current revision from one repeatable-read transaction. */
  async changesPage(db: DbExecutor, since: number, limit: number): Promise<{ revision: number; rows: AdminChangeRow[] }> {
    await db.execute(sql`begin isolation level repeatable read read only`);
    try {
      const result = await db.execute(sql`
        select revision, entity_type, entity_code, action, before, after, actor, created_at
        from change_log where revision > ${since}
        order by revision asc limit ${limit}
      `);
      const revision = await this.revision(db);
      await db.execute(sql`commit`);
      return { revision, rows: rows<AdminChangeRow>(result) };
    } catch (error) {
      await db.execute(sql`rollback`);
      throw error;
    }
  }

  /**
   * Serialises every category/parent mutation so concurrent parent changes
   * cannot validate against the same old hierarchy and jointly form a cycle.
   */
  lockHierarchy(db: DbExecutor): Promise<unknown> {
    return db.execute(sql`select pg_advisory_xact_lock(${HIERARCHY_LOCK_KEY})`);
  }

  categoryById(db: DbExecutor, id: string, lock = false) {
    const query = db.select().from(categories).where(eq(categories.id, id));
    return (lock ? query.for("update") : query).then((found) => found[0] ?? null);
  }

  gradeById(db: DbExecutor, id: string, lock = false) {
    const query = db.select().from(grades).where(eq(grades.id, id));
    return (lock ? query.for("update") : query).then((found) => found[0] ?? null);
  }

  productById(db: DbExecutor, id: string, lock = false) {
    const query = db.select().from(products).where(eq(products.id, id));
    return (lock ? query.for("update") : query).then((found) => found[0] ?? null);
  }

  colourById(db: DbExecutor, id: string, lock = false) {
    const query = db.select().from(colours).where(eq(colours.id, id));
    return (lock ? query.for("update") : query).then((found) => found[0] ?? null);
  }

  createCategory(db: DbExecutor, values: typeof categories.$inferInsert) {
    return db.insert(categories).values(values).returning().then((found) => found[0]!);
  }

  createGrade(db: DbExecutor, values: typeof grades.$inferInsert) {
    return db.insert(grades).values(values).returning().then((found) => found[0]!);
  }

  createProduct(db: DbExecutor, values: typeof products.$inferInsert) {
    return db.insert(products).values(values).returning().then((found) => found[0]!);
  }

  createColour(db: DbExecutor, values: typeof colours.$inferInsert) {
    return db.insert(colours).values(values).returning().then((found) => found[0]!);
  }

  async updateCategory(db: DbExecutor, id: string, version: number, values: Partial<typeof categories.$inferInsert>) {
    const found = await db.update(categories).set({
      ...values, version: sql`${categories.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(categories.id, id), eq(categories.version, version))).returning();
    return found[0] ?? null;
  }

  async updateGrade(db: DbExecutor, id: string, version: number, values: Partial<typeof grades.$inferInsert>) {
    const found = await db.update(grades).set({
      ...values, version: sql`${grades.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(grades.id, id), eq(grades.version, version))).returning();
    return found[0] ?? null;
  }

  async updateProduct(db: DbExecutor, id: string, version: number, values: Partial<typeof products.$inferInsert>) {
    const found = await db.update(products).set({
      ...values, version: sql`${products.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(products.id, id), eq(products.version, version))).returning();
    return found[0] ?? null;
  }

  async updateColour(db: DbExecutor, id: string, version: number, values: Partial<typeof colours.$inferInsert>) {
    const found = await db.update(colours).set({
      ...values, version: sql`${colours.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(colours.id, id), eq(colours.version, version))).returning();
    return found[0] ?? null;
  }

  async isDescendant(db: DbExecutor, ancestorId: string, candidateId: string): Promise<boolean> {
    const result = await db.execute(sql`
      with recursive descendants as (
        select id, 0 as depth from categories where id = ${ancestorId}
        union
        select c.id, d.depth + 1 from categories c join descendants d on c.parent_id = d.id
        where d.depth < 64
      ) select exists(select 1 from descendants where id = ${candidateId}) as found
    `);
    return result.rows[0]?.found === true;
  }

  /**
   * Adds an alias only if it is free: re-insertion for the same owner is a
   * no-op, while an alias owned by another entity of the same type — or one
   * that shadows another entity's canonical code — is a 409 conflict.
   */
  async addAlias(db: DbExecutor, entityType: EntityType, entityId: string, alias: string, kind: "legacy_code" | "former_name"): Promise<void> {
    const existing = await db.execute(sql`
      select entity_id from aliases where entity_type = ${entityType} and alias = ${alias}
    `);
    const owners = rows<{ entity_id: string }>(existing);
    if (owners.length > 0) {
      if (owners.some((owner) => owner.entity_id !== entityId)) {
        throw new ConflictError(`alias '${alias}' already belongs to another ${entityType}`, [alias]);
      }
      return;
    }
    const table = entityType === "category" ? "categories"
      : entityType === "grade" ? "grades"
        : entityType === "product" ? "products" : "colours";
    const codeOwner = await db.execute(sql`
      select id from ${sql.raw(table)} where code = ${alias} limit 1
    `);
    const ownersByCode = rows<{ id: string }>(codeOwner);
    if (ownersByCode.length > 0 && ownersByCode.some((owner) => owner.id !== entityId)) {
      throw new ConflictError(`alias '${alias}' collides with another ${entityType}'s code`, [alias]);
    }
    // Plain insert: a concurrent conflicting alias surfaces as a unique
    // violation, which the service translates into a safe 409 conflict.
    await db.insert(aliases).values({ entityType, entityId, alias, kind });
  }

  syncGradeProductNames(db: DbExecutor, gradeId: string, gradeName: string) {
    return db.update(products).set({ name: `${gradeName} Block` })
      .where(and(eq(products.gradeId, gradeId), sql`${products.nameOverride} is null`));
  }

  async recordChange(
    db: DbExecutor,
    entityType: EntityType,
    entityCode: string,
    action: "created" | "updated",
    before: unknown,
    after: unknown,
    actor: string,
  ): Promise<number> {
    const state = await db.update(knowledgeState).set({
      revision: sql`${knowledgeState.revision} + 1`, updatedAt: new Date(),
    }).where(eq(knowledgeState.id, true)).returning({ revision: knowledgeState.revision });
    const revision = state[0]?.revision;
    if (revision === undefined) throw new Error("knowledge_state is not initialised; run the seed");
    await db.insert(changeLog).values({ revision, entityType, entityCode, action, before, after, actor });
    return revision;
  }
}

