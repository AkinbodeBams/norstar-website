#!/usr/bin/env tsx
// Idempotent, atomic seed. Inserts the initial Norstar catalogue only; rows
// already present (possibly edited through the admin API) are left untouched.
// All product metadata comes from src/knowledge/fallback.json.
// Usage: DATABASE_URL=postgres://... npm run db:seed
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { and, eq } from "drizzle-orm";
import { aliases, categories, colours, grades, knowledgeState, products } from "./schema";
import { databaseUrl, type KnowledgeDatabase } from "./client";
import fallback from "../../knowledge/fallback.json";

type EntityType = "category" | "grade" | "product" | "colour";
type SeedDb = KnowledgeDatabase;

const codeTables = { category: categories, grade: grades, product: products, colour: colours } as const;

/** fallback.json widens to string; only the two legal statuses are seeded. */
function statusOf(value: string): "active" | "inactive" {
  return value === "inactive" ? "inactive" : "active";
}

/**
 * Re-inserting an alias for the same owner is a no-op; an alias owned by
 * another entity, or shadowed by another entity's canonical code, is an error
 * the operator must resolve rather than silently corrupting resolution.
 */
async function insertAlias(db: SeedDb, type: EntityType, entityId: string, alias: string, kind: "legacy_code" | "former_name") {
  const existing = await db.select().from(aliases).where(and(eq(aliases.entityType, type), eq(aliases.alias, alias)));
  if (existing.length > 0) {
    if (existing.some((row) => row.entityId !== entityId)) {
      throw new Error(`Seed error: ${type} alias '${alias}' already belongs to another ${type}`);
    }
    return;
  }
  const table = codeTables[type];
  const codeOwner = await db.select({ id: table.id }).from(table).where(eq(table.code, alias));
  if (codeOwner.some((row) => row.id !== entityId)) {
    throw new Error(`Seed error: ${type} alias '${alias}' collides with another ${type}'s code`);
  }
  await db.insert(aliases).values({ entityType: type, entityId, alias, kind }).onConflictDoNothing();
}

export async function runSeed(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    const db = drizzle(client);
    await db.transaction(async (tx) => {
      await tx.insert(knowledgeState).values({ id: true, revision: 0 }).onConflictDoNothing();

      // Categories: parents before children.
      const pending = [...fallback.categories];
      const categoryIdByCode = new Map<string, string>();
      while (pending.length > 0) {
        const next = pending.filter((c) => c.parentCode === null || categoryIdByCode.has(c.parentCode));
        if (next.length === 0) throw new Error("Seed error: category parent cycle in fallback.json");
        for (const c of next) {
          await tx.insert(categories).values({
            code: c.code,
            name: c.name,
            description: c.description,
            parentId: c.parentCode ? categoryIdByCode.get(c.parentCode) ?? null : null,
            sortOrder: c.sortOrder,
            status: statusOf(c.status),
          }).onConflictDoNothing();
          const row = await tx.select({ id: categories.id }).from(categories).where(eq(categories.code, c.code));
          const id = row[0]?.id;
          if (!id) throw new Error(`Seed error: category ${c.code} missing after insert`);
          categoryIdByCode.set(c.code, id);
          pending.splice(pending.indexOf(c), 1);
        }
      }

      const gradeIdByCode = new Map<string, string>();
      const gradeNameByCode = new Map<string, string>();
      for (const g of fallback.grades) {
        const categoryId = categoryIdByCode.get(g.categoryCode);
        if (!categoryId) throw new Error(`Seed error: category ${g.categoryCode} not found`);
        await tx.insert(grades).values({
          code: g.code, name: g.name, categoryId, sortOrder: g.sortOrder, status: statusOf(g.status),
        }).onConflictDoNothing();
        const row = await tx.select({ id: grades.id, name: grades.name }).from(grades).where(eq(grades.code, g.code));
        const grade = row[0];
        if (!grade) throw new Error(`Seed error: grade ${g.code} missing after insert`);
        gradeIdByCode.set(g.code, grade.id);
        gradeNameByCode.set(g.code, grade.name);
        for (const formerName of g.formerNames) {
          await insertAlias(tx, "grade", grade.id, formerName, "former_name");
        }
      }

      for (const p of fallback.products) {
        const categoryId = categoryIdByCode.get(p.categoryCode);
        if (!categoryId) throw new Error(`Seed error: category ${p.categoryCode} not found`);
        const gradeId = p.gradeCode ? gradeIdByCode.get(p.gradeCode) ?? null : null;
        if (p.gradeCode && !gradeId) throw new Error(`Seed error: grade ${p.gradeCode} not found`);
        const name = p.nameOverride ?? (p.gradeCode ? `${gradeNameByCode.get(p.gradeCode)} Block` : null);
        if (!name) throw new Error(`Seed error: product ${p.code} has neither a name override nor a grade`);
        await tx.insert(products).values({
          code: p.code,
          name,
          categoryId,
          gradeId,
          nameOverride: p.nameOverride,
          description: p.description,
          sizeInches: p.sizeInches,
          lengthMm: p.lengthMm,
          widthMm: p.widthMm,
          heightMm: p.heightMm,
          defaultColourHex: p.defaultColourHex,
          toneHex: p.toneHex,
          modelKey: p.modelKey,
          imagePath: p.imagePath,
          imageAlt: p.imageAlt,
          sortOrder: p.sortOrder,
          status: statusOf(p.status),
        }).onConflictDoNothing();
        const row = await tx.select({ id: products.id }).from(products).where(eq(products.code, p.code));
        const id = row[0]?.id;
        if (!id) throw new Error(`Seed error: product ${p.code} missing after insert`);
        for (const legacy of p.legacyCodes) {
          await insertAlias(tx, "product", id, legacy, "legacy_code");
        }
      }

      for (const c of fallback.colours) {
        await tx.insert(colours).values({
          code: c.code, name: c.name, hex: c.hex, sortOrder: c.sortOrder, status: statusOf(c.status),
        }).onConflictDoNothing();
      }
    });

    const counts = await client.query<{ table: string; n: string }>(`
      select 'categories' table, count(*) n from categories
      union all select 'grades', count(*) from grades
      union all select 'products', count(*) from products
      union all select 'colours', count(*) from colours
      union all select 'aliases', count(*) from aliases
      union all select 'change_log', count(*) from change_log
    `);
    console.log("Seed complete:", counts.rows.map((r) => `${r.table}=${r.n}`).join(", "));
  } finally {
    await client.end();
  }
}

const invokedDirectly = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop() ?? "");
if (invokedDirectly) {
  await runSeed(databaseUrl());
}
