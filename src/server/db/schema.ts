import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, foreignKey, index, integer, jsonb, pgTable,
  text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";

const slug = sql.raw(`'^[a-z0-9]+(-[a-z0-9]+)*$'`);
const hex = sql.raw(`'^#[0-9a-f]{6}$'`);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  version: integer("version").notNull().default(1),
};
const status = text("status", { enum: ["active", "inactive"] as const }).notNull().default("active");
const sortOrder = integer("sort_order").notNull().default(0);

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id),
  sortOrder,
  status,
  ...timestamps,
}, (t) => [
  check("categories_code_slug", sql`${t.code} ~ ${slug}`),
  check("categories_version_positive", sql`${t.version} > 0`),
  index("categories_parent_idx").on(t.parentId),
]);

export const grades = pgTable("grades", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  sortOrder,
  status,
  ...timestamps,
}, (t) => [
  check("grades_code_slug", sql`${t.code} ~ ${slug}`),
  check("grades_version_positive", sql`${t.version} > 0`),
  index("grades_category_idx").on(t.categoryId),
  // Target of the products same-category invariant below. A UNIQUE
  // constraint (not just an index) is required for the composite FK.
  unique("grades_id_category_unique").on(t.id, t.categoryId),
]);

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  // Denormalised display name; kept in sync by the service on grade rename.
  name: text("name").notNull(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  gradeId: uuid("grade_id"),
  nameOverride: text("name_override"),
  description: text("description").notNull().default(""),
  sizeInches: integer("size_inches"),
  lengthMm: integer("length_mm"),
  widthMm: integer("width_mm"),
  heightMm: integer("height_mm"),
  defaultColourHex: text("default_colour_hex"),
  toneHex: text("tone_hex"),
  modelKey: text("model_key").notNull(),
  imagePath: text("image_path").notNull(),
  imageAlt: text("image_alt").notNull(),
  sortOrder,
  status,
  ...timestamps,
}, (t) => [
  check("products_code_slug", sql`${t.code} ~ ${slug}`),
  check("products_version_positive", sql`${t.version} > 0`),
  check("products_colour_hex", sql`${t.defaultColourHex} IS NULL OR ${t.defaultColourHex} ~ ${hex}`),
  check("products_tone_hex", sql`${t.toneHex} IS NULL OR ${t.toneHex} ~ ${hex}`),
  check("products_size_positive", sql`${t.sizeInches} IS NULL OR ${t.sizeInches} > 0`),
  check("products_name_source", sql`${t.nameOverride} IS NOT NULL OR ${t.gradeId} IS NOT NULL`),
  // Database-level invariant: a product's grade belongs to the product's category.
  foreignKey({
    name: "products_grade_category_fk",
    columns: [t.gradeId, t.categoryId],
    foreignColumns: [grades.id, grades.categoryId],
  }),
  index("products_category_idx").on(t.categoryId),
  index("products_grade_idx").on(t.gradeId),
]);

export const colours = pgTable("colours", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  hex: text("hex").notNull(),
  sortOrder,
  status,
  ...timestamps,
}, (t) => [
  check("colours_code_slug", sql`${t.code} ~ ${slug}`),
  check("colours_version_positive", sql`${t.version} > 0`),
  check("colours_hex_format", sql`${t.hex} ~ ${hex}`),
]);

export const aliases = pgTable("aliases", {
  id: uuid("id").primaryKey().defaultRandom(),
  entityType: text("entity_type", { enum: ["category", "grade", "product", "colour"] as const }).notNull(),
  entityId: uuid("entity_id").notNull(),
  alias: text("alias").notNull(),
  kind: text("kind", { enum: ["legacy_code", "former_name"] as const }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("aliases_entity_alias_unique").on(t.entityType, t.alias),
  index("aliases_entity_idx").on(t.entityType, t.entityId),
]);

export const changeLog = pgTable("change_log", {
  id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
  revision: bigint("revision", { mode: "number" }).notNull().unique(),
  entityType: text("entity_type", { enum: ["category", "grade", "product", "colour"] as const }).notNull(),
  entityCode: text("entity_code").notNull(),
  action: text("action", { enum: ["created", "updated"] as const }).notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  actor: text("actor").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const knowledgeState = pgTable("knowledge_state", {
  id: boolean("id").primaryKey().default(true),
  revision: bigint("revision", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("knowledge_state_single_row", sql`${t.id}`),
]);

export const blogPosts = pgTable("blog_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  content: jsonb("content").$type<Record<string, unknown>>().notNull(),
  category: text("category").notNull().default(""),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  author: text("author").notNull(),
  featuredImage: text("featured_image").notNull().default(""),
  featuredImageAlt: text("featured_image_alt").notNull().default(""),
  seoTitle: text("seo_title").notNull().default(""),
  seoDescription: text("seo_description").notNull().default(""),
  status: text("status", { enum: ["draft", "published", "archived"] as const }).notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [
  check("blog_posts_slug_format", sql`${t.slug} ~ ${slug}`),
  check("blog_posts_status", sql`${t.status} IN ('draft', 'published', 'archived')`),
  index("blog_posts_status_updated_idx").on(t.status, t.updatedAt),
]);

export const blogMedia = pgTable("blog_media", {
  id: uuid("id").primaryKey().defaultRandom(),
  objectKey: text("object_key").notNull().unique(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const siteSettings = pgTable("site_settings", {
  id: integer("id").primaryKey().default(1),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type EntityTable = typeof categories | typeof grades | typeof products | typeof colours;
