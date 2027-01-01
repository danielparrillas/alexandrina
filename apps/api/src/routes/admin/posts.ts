import { isLocale, type Locale } from '@repo/shared/locales';
import {
  postCreateSchema,
  postListQuerySchema,
  postTranslationInputSchema,
  postUpdateSchema,
  type PostTranslationInput,
} from '@repo/shared/schemas';
import type { BatchItem } from 'drizzle-orm/batch';
import { and, count, desc, eq, exists, inArray, like, ne, notExists, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema, type Db } from '../../db.ts';
import { apiError } from '../../lib/errors.ts';
import { loadSettings } from '../../lib/settings.ts';
import { markSiteChanged } from '../../lib/site-publish.ts';
import { jsonBody, queryParams } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

const p = schema.posts;
const t = schema.postTranslations;

async function assertSection(db: Db, sectionId: string) {
  const [section] = await db.select({ id: schema.sections.id }).from(schema.sections).where(eq(schema.sections.id, sectionId)).limit(1);
  if (!section) apiError(400, 'SECTION_NOT_FOUND', 'Section not found');
}

async function assertCoverImage(db: Db, key: string | null) {
  if (!key) return;
  const [image] = await db
    .select({ id: schema.media.id })
    .from(schema.media)
    .where(and(eq(schema.media.key, key), eq(schema.media.kind, 'IMAGE')))
    .limit(1);
  if (!image) apiError(400, 'MEDIA_NOT_FOUND', 'Cover image not found in the media library');
}

/** Dos posts pueden compartir slug en idiomas distintos, pero no en el mismo. */
async function assertSlugFree(db: Db, locale: string, slug: string, exceptPostId?: string) {
  const [taken] = await db
    .select({ id: t.id })
    .from(t)
    .where(and(eq(t.locale, locale), eq(t.slug, slug), exceptPostId ? ne(t.postId, exceptPostId) : undefined))
    .limit(1);
  if (taken) apiError(409, 'SLUG_TAKEN', `Slug "${slug}" is already used in ${locale}`, { locale });
}

async function requireWritableLocale(db: Db, locale: string): Promise<Locale> {
  const settings = await loadSettings(db);
  if (!isLocale(locale) || !settings.enabledLocales.includes(locale)) {
    apiError(400, 'LOCALE_INACTIVE', `Locale "${locale}" is not active`);
  }
  return locale;
}

async function loadPost(db: Db, id: string) {
  const [post] = await db.select().from(p).where(eq(p.id, id)).limit(1);
  if (!post) apiError(404, 'NOT_FOUND', 'Post not found');
  const translations = await db.select().from(t).where(eq(t.postId, id));
  return { post, translations };
}

function presentPost(post: Awaited<ReturnType<typeof loadPost>>) {
  return {
    ...post.post,
    // La sección queda fija desde la primera publicación de cualquier traducción.
    sectionLocked: post.translations.some((row) => row.publishedAt !== null),
    translations: Object.fromEntries(
      post.translations.map((row) => [row.locale, { ...row, slugLocked: row.publishedAt !== null }]),
    ),
  };
}

export const adminPostsRoutes = new Hono<AppEnv>()
  .use(requireAdmin())
  .get('/', queryParams(postListQuerySchema), async (c) => {
    const db = c.var.db;
    const query = c.req.valid('query');
    const conditions = and(
      query.sectionId ? eq(p.sectionId, query.sectionId) : undefined,
      query.missing
        ? notExists(db.select({ one: sql`1` }).from(t).where(and(eq(t.postId, p.id), eq(t.locale, query.missing))))
        : undefined,
      query.q
        ? exists(db.select({ one: sql`1` }).from(t).where(and(eq(t.postId, p.id), like(t.title, `%${query.q.replace(/[%_]/g, '')}%`))))
        : undefined,
    );

    const [totalRow] = await db.select({ total: count() }).from(p).where(conditions);
    const posts = await db
      .select({
        id: p.id,
        sectionId: p.sectionId,
        coverImage: p.coverImage,
        updatedAt: p.updatedAt,
        createdAt: p.createdAt,
        authorName: schema.adminUsers.name,
      })
      .from(p)
      .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, p.authorId))
      .where(conditions)
      .orderBy(desc(p.updatedAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);

    const translations = posts.length
      ? await db
          .select({ postId: t.postId, locale: t.locale, title: t.title, slug: t.slug, status: t.status, publishedAt: t.publishedAt, updatedAt: t.updatedAt })
          .from(t)
          .where(inArray(t.postId, posts.map((post) => post.id)))
      : [];

    return c.json({
      page: query.page,
      pageSize: query.pageSize,
      total: totalRow?.total ?? 0,
      items: posts.map((post) => ({
        ...post,
        translations: Object.fromEntries(
          translations.filter((row) => row.postId === post.id).map(({ postId: _postId, ...row }) => [row.locale, row]),
        ),
      })),
    });
  })
  .post('/', jsonBody(postCreateSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    await assertSection(db, input.sectionId);
    await assertCoverImage(db, input.coverImage);

    const entries = Object.entries(input.translations) as [Locale, PostTranslationInput][];
    for (const [locale, translation] of entries) {
      await requireWritableLocale(db, locale);
      await assertSlugFree(db, locale, translation.slug);
    }

    const id = crypto.randomUUID();
    const now = new Date();
    const anyPublished = entries.some(([, translation]) => translation.status === 'PUBLISHED');
    const statements: BatchItem<'sqlite'>[] = [
      db.insert(p).values({ id, sectionId: input.sectionId, authorId: c.var.user.id, author: input.author, coverImage: input.coverImage }),
      ...entries.map(([locale, translation]) =>
        db.insert(t).values({
          postId: id,
          locale,
          ...translation,
          // publishedAt se asigna la primera vez que se publica cada traducción.
          publishedAt: translation.status === 'PUBLISHED' ? now : null,
        }),
      ),
    ];
    if (anyPublished) statements.push(markSiteChanged(db));
    await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);

    return c.json(presentPost(await loadPost(db, id)), 201);
  })
  .get('/:id', async (c) => {
    return c.json(presentPost(await loadPost(c.var.db, c.req.param('id'))));
  })
  .put('/:id', jsonBody(postUpdateSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    const current = await loadPost(db, c.req.param('id'));

    if (input.sectionId !== current.post.sectionId) {
      if (current.translations.some((row) => row.publishedAt !== null)) {
        apiError(409, 'SECTION_LOCKED', 'The section is locked after the first publication');
      }
      await assertSection(db, input.sectionId);
    }
    await assertCoverImage(db, input.coverImage);

    const changed =
      input.sectionId !== current.post.sectionId ||
      input.author !== current.post.author ||
      input.coverImage !== current.post.coverImage;
    const affectsSite = changed && current.translations.some((row) => row.status === 'PUBLISHED');
    await db.batch([
      db.update(p).set({ sectionId: input.sectionId, author: input.author, coverImage: input.coverImage, updatedAt: new Date() }).where(eq(p.id, current.post.id)),
      ...(affectsSite ? [markSiteChanged(db)] : []),
    ]);
    return c.json(presentPost(await loadPost(db, current.post.id)));
  })
  .put('/:id/translations/:locale', jsonBody(postTranslationInputSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    const current = await loadPost(db, c.req.param('id'));
    const locale = await requireWritableLocale(db, c.req.param('locale'));
    const before = current.translations.find((row) => row.locale === locale);

    // Desde la primera publicación, el slug queda bloqueado para no romper enlaces.
    if (before?.publishedAt && before.slug !== input.slug) {
      apiError(409, 'SLUG_LOCKED', 'The slug is locked after the first publication', { locale });
    }
    await assertSlugFree(db, locale, input.slug, current.post.id);

    const now = new Date();
    const publishedAt = before?.publishedAt ?? (input.status === 'PUBLISHED' ? now : null);
    // Publicar, despublicar o editar una publicada cambia el sitio. Los borradores no.
    const affectsSite = input.status === 'PUBLISHED' || before?.status === 'PUBLISHED';

    await db.batch([
      db
        .insert(t)
        .values({ postId: current.post.id, locale, ...input, publishedAt })
        .onConflictDoUpdate({ target: [t.postId, t.locale], set: { ...input, publishedAt, updatedAt: now } }),
      db.update(p).set({ updatedAt: now }).where(eq(p.id, current.post.id)),
      ...(affectsSite ? [markSiteChanged(db)] : []),
    ]);
    return c.json(presentPost(await loadPost(db, current.post.id)));
  })
  .delete('/:id/translations/:locale', requireAdmin(['ADMIN']), async (c) => {
    const db = c.var.db;
    const current = await loadPost(db, c.req.param('id'));
    const target = current.translations.find((row) => row.locale === c.req.param('locale'));
    if (!target) apiError(404, 'NOT_FOUND', 'Translation not found');

    const wasPublished = target.status === 'PUBLISHED';
    const isLast = current.translations.length === 1;
    await db.batch([
      // Un post sin traducciones no tiene sentido: se elimina completo.
      isLast ? db.delete(p).where(eq(p.id, current.post.id)) : db.delete(t).where(eq(t.id, target.id)),
      ...(wasPublished ? [markSiteChanged(db)] : []),
    ]);
    // El panel avisa que seguirá visible en el sitio hasta la próxima publicación.
    return c.json({ deletedPost: isLast, wasPublished });
  })
  .delete('/:id', requireAdmin(['ADMIN']), async (c) => {
    const db = c.var.db;
    const current = await loadPost(db, c.req.param('id'));
    const wasPublished = current.translations.some((row) => row.status === 'PUBLISHED');
    await db.batch([db.delete(p).where(eq(p.id, current.post.id)), ...(wasPublished ? [markSiteChanged(db)] : [])]);
    return c.json({ deletedPost: true, wasPublished });
  });

