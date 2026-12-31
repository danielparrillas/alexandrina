import { publicPostsQuerySchema } from '@repo/shared/schemas';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema } from '../../db.ts';
import { loadSettings, requireActiveLocale } from '../../lib/settings.ts';
import { queryParams } from '../../lib/validate.ts';
import type { AppEnv } from '../../types.ts';

const p = schema.posts;
const t = schema.postTranslations;
const st = schema.sectionTranslations;

/**
 * Solo traducciones PUBLISHED del idioma pedido, con paginación. Cada una lleva
 * las direcciones de sus otras traducciones publicadas en idiomas activos.
 */
export const publicPostsRoutes = new Hono<AppEnv>().get('/', queryParams(publicPostsQuerySchema), async (c) => {
  const db = c.var.db;
  const query = c.req.valid('query');
  const settings = await loadSettings(db);
  const locale = requireActiveLocale(settings, query.locale);

  let sectionId: string | undefined;
  if (query.section) {
    const [section] = await db
      .select({ id: schema.sections.id })
      .from(schema.sections)
      .where(eq(schema.sections.key, query.section))
      .limit(1);
    if (!section) return c.json({ locale, page: query.page, pageSize: query.pageSize, total: 0, items: [] });
    sectionId = section.id;
  }

  const where = and(eq(t.locale, locale), eq(t.status, 'PUBLISHED'), sectionId ? eq(p.sectionId, sectionId) : undefined);

  const [totalRow] = await db.select({ total: count() }).from(t).innerJoin(p, eq(p.id, t.postId)).where(where);

  const rows = await db
    .select({
      postId: p.id,
      sectionId: p.sectionId,
      coverImage: p.coverImage,
      postUpdatedAt: p.updatedAt,
      slug: t.slug,
      title: t.title,
      excerpt: t.excerpt,
      content: t.content,
      coverAlt: t.coverAlt,
      publishedAt: t.publishedAt,
      updatedAt: t.updatedAt,
      authorName: schema.adminUsers.name,
    })
    .from(t)
    .innerJoin(p, eq(p.id, t.postId))
    .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, p.authorId))
    .where(where)
    .orderBy(desc(t.publishedAt), desc(t.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  const postIds = rows.map((row) => row.postId);
  const sectionIds = [...new Set(rows.map((row) => row.sectionId))];

  const [sectionRows, otherTranslations] = await Promise.all([
    sectionIds.length
      ? db
          .select({ sectionId: st.sectionId, locale: st.locale, slug: st.slug, key: schema.sections.key })
          .from(st)
          .innerJoin(schema.sections, eq(schema.sections.id, st.sectionId))
          .where(and(inArray(st.sectionId, sectionIds), inArray(st.locale, settings.enabledLocales)))
      : Promise.resolve([]),
    postIds.length
      ? db
          .select({ postId: t.postId, locale: t.locale, slug: t.slug })
          .from(t)
          .where(and(inArray(t.postId, postIds), eq(t.status, 'PUBLISHED'), inArray(t.locale, settings.enabledLocales)))
      : Promise.resolve([]),
  ]);

  const sectionSlug = (id: string, loc: string) => sectionRows.find((s) => s.sectionId === id && s.locale === loc);

  const items = rows.map((row) => {
    const section = sectionSlug(row.sectionId, locale);
    return {
      id: row.postId,
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      content: row.content,
      coverImage: row.coverImage,
      coverAlt: row.coverAlt,
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt > row.postUpdatedAt ? row.updatedAt : row.postUpdatedAt,
      author: row.authorName,
      section: { key: section?.key ?? '', slug: section?.slug ?? '' },
      alternates: otherTranslations
        .filter((other) => other.postId === row.postId && other.locale !== locale)
        .flatMap((other) => {
          const otherSection = sectionSlug(row.sectionId, other.locale);
          return otherSection ? [{ locale: other.locale, sectionSlug: otherSection.slug, slug: other.slug }] : [];
        }),
    };
  });

  return c.json({ locale, page: query.page, pageSize: query.pageSize, total: totalRow?.total ?? 0, items });
});
