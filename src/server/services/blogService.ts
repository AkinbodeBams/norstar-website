import { and, count, desc, eq, ilike, ne, sql } from "drizzle-orm";
import type { z } from "zod";
import type { KnowledgeDatabase } from "../db/client";
import { blogPosts } from "../db/schema";
import type { blogInput, blogQuery, blogUpdate } from "../dto/blog";
import { ConflictError, NotFoundError } from "../errors";

export const PAGE_SIZE = 20;

async function uniqueSlug<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    if ((e.code ?? e.cause?.code) === "23505") throw new ConflictError("another article already uses this slug");
    throw error;
  }
}

export async function listPosts(db: KnowledgeDatabase, { q, status, page }: z.infer<typeof blogQuery>) {
  const where = and(
    q ? ilike(blogPosts.title, `%${q.replace(/[\\%_]/g, "\\$&")}%`) : undefined,
    status ? eq(blogPosts.status, status) : undefined,
  );
  // One pg client per request, so these run one after another.
  const items = await db.select().from(blogPosts).where(where)
    .orderBy(desc(blogPosts.updatedAt), blogPosts.id).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);
  const [matched] = await db.select({ n: count() }).from(blogPosts).where(where);
  const groups = await db.select({ status: blogPosts.status, n: count() }).from(blogPosts).groupBy(blogPosts.status);
  const totals = { draft: 0, published: 0, archived: 0 };
  for (const g of groups) totals[g.status] = g.n;
  return { items, matched: matched?.n ?? 0, totals };
}

export async function getPost(db: KnowledgeDatabase, id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new NotFoundError("article not found");
  const [post] = await db.select().from(blogPosts).where(eq(blogPosts.id, id));
  if (!post) throw new NotFoundError("article not found");
  return post;
}

export async function createPost(db: KnowledgeDatabase, input: z.infer<typeof blogInput>) {
  const [post] = await uniqueSlug(() => db.insert(blogPosts)
    .values({ ...input, publishedAt: input.status === "published" ? new Date() : null }).returning());
  return post!;
}

export async function updatePost(db: KnowledgeDatabase, id: string, { version, ...input }: z.infer<typeof blogUpdate>) {
  await getPost(db, id);
  const [post] = await uniqueSlug(() => db.update(blogPosts).set({
    ...input,
    version: version + 1,
    updatedAt: new Date(),
    // Keeps the first publication date through archive and restore.
    ...(input.status === "published" ? { publishedAt: sql`coalesce(${blogPosts.publishedAt}, now())` } : {}),
  }).where(and(eq(blogPosts.id, id), eq(blogPosts.version, version))).returning());
  if (!post) throw new ConflictError("this article changed elsewhere; reload before saving");
  return post;
}

export async function deletePost(db: KnowledgeDatabase, id: string) {
  await getPost(db, id);
  await db.delete(blogPosts).where(eq(blogPosts.id, id));
}

// Public reads. Every query is limited to published articles.
const PUBLIC_PAGE_SIZE = 9;
const live = eq(blogPosts.status, "published");
const card = {
  id: blogPosts.id, slug: blogPosts.slug, title: blogPosts.title, excerpt: blogPosts.excerpt, category: blogPosts.category,
  featuredImage: blogPosts.featuredImage, featuredImageAlt: blogPosts.featuredImageAlt, publishedAt: blogPosts.publishedAt,
};

export async function listPublished(db: KnowledgeDatabase, { q, category, page }: { q: string; category: string; page: number }) {
  const where = and(
    live,
    q ? ilike(blogPosts.title, `%${q.replace(/[\\%_]/g, "\\$&")}%`) : undefined,
    category ? eq(blogPosts.category, category) : undefined,
  );
  const items = await db.select(card).from(blogPosts).where(where)
    .orderBy(desc(blogPosts.publishedAt), blogPosts.id).limit(PUBLIC_PAGE_SIZE).offset((page - 1) * PUBLIC_PAGE_SIZE);
  const [matched] = await db.select({ n: count() }).from(blogPosts).where(where);
  const categories = await db.selectDistinct({ name: blogPosts.category }).from(blogPosts)
    .where(and(live, ne(blogPosts.category, ""))).orderBy(blogPosts.category);
  return { items, pages: Math.max(1, Math.ceil((matched?.n ?? 0) / PUBLIC_PAGE_SIZE)), categories: categories.map((c) => c.name) };
}

export async function getPublished(db: KnowledgeDatabase, slug: string) {
  const [post] = await db.select().from(blogPosts).where(and(live, eq(blogPosts.slug, slug)));
  if (!post) return null;
  // Same category first, then the newest of the rest.
  const related = await db.select(card).from(blogPosts).where(and(live, ne(blogPosts.id, post.id)))
    .orderBy(sql`(${blogPosts.category} = ${post.category}) desc`, desc(blogPosts.publishedAt)).limit(3);
  return { post, related };
}
