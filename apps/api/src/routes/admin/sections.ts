import type { Locale } from '@repo/shared/locales';
import { sectionInputSchema, sectionUpdateSchema, type SectionTranslationInput } from '@repo/shared/schemas';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema, type Db } from '../../db.ts';
import { apiError } from '../../lib/errors.ts';
import { loadSettings } from '../../lib/settings.ts';
import { markSiteChanged } from '../../lib/site-publish.ts';
import { jsonBody } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

const s = schema.sections;
const st = schema.sectionTranslations;

type Translations = Partial<Record<Locale, SectionTranslationInput>>;

/** Idiomas en los que la sección tiene posts publicados: su slug queda bloqueado. */
async function publishedLocales(db: Db, sectionId: string): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ locale: schema.postTranslations.locale })
    .from(schema.postTranslations)
    .innerJoin(schema.posts, eq(schema.posts.id, schema.postTranslations.postId))
    .where(and(eq(schema.posts.sectionId, sectionId), eq(schema.postTranslations.status, 'PUBLISHED')));
  return new Set(rows.map((row) => row.locale));
}

/** Las secciones necesitan nombre, descripción y slug en todos los idiomas activos. */
function assertAllEnabledLocales(enabled: readonly Locale[], translations: Translations) {
  const missing = enabled.filter((locale) => !translations[locale]);
  if (missing.length > 0) {
    apiError(400, 'VALIDATION', 'Sections need every active locale', { missing });
  }
}

async function assertSlugsFree(db: Db, translations: Translations, exceptSectionId?: string) {
  for (const [locale, translation] of Object.entries(translations)) {
    if (!translation) continue;
    const [taken] = await db
      .select({ id: st.id })
      .from(st)
      .where(and(eq(st.locale, locale), eq(st.slug, translation.slug), exceptSectionId ? ne(st.sectionId, exceptSectionId) : undefined))
      .limit(1);
    if (taken) apiError(409, 'SLUG_TAKEN', `Slug "${translation.slug}" is already used in ${locale}`, { locale });
  }
}

function upsertTranslations(db: Db, sectionId: string, translations: Translations) {
  return Object.entries(translations).flatMap(([locale, translation]) =>
    translation
      ? [
          db
            .insert(st)
            .values({ sectionId, locale, ...translation })
            .onConflictDoUpdate({ target: [st.sectionId, st.locale], set: { ...translation } }),
        ]
      : [],
  );
}

export const adminSectionsRoutes = new Hono<AppEnv>()
  // El editor de posts necesita la lista; gestionar secciones es solo para ADMIN.
  .get('/', requireAdmin(), async (c) => {
    const db = c.var.db;
    const sections = await db.select().from(s).orderBy(asc(s.sortOrder), asc(s.key));
    const translations = await db.select().from(st);
    const postCounts = await db
      .select({ sectionId: schema.posts.sectionId, total: count() })
      .from(schema.posts)
      .groupBy(schema.posts.sectionId);
    const published = await db
      .selectDistinct({ sectionId: schema.posts.sectionId, locale: schema.postTranslations.locale })
      .from(schema.postTranslations)
      .innerJoin(schema.posts, eq(schema.posts.id, schema.postTranslations.postId))
      .where(eq(schema.postTranslations.status, 'PUBLISHED'));

    return c.json({
      items: sections.map((section) => ({
        ...section,
        postCount: postCounts.find((row) => row.sectionId === section.id)?.total ?? 0,
        lockedLocales: published.filter((row) => row.sectionId === section.id).map((row) => row.locale),
        translations: Object.fromEntries(
          translations
            .filter((t) => t.sectionId === section.id)
            .map((t) => [t.locale, { slug: t.slug, name: t.name, description: t.description }]),
        ),
      })),
    });
  })
  .post('/', requireAdmin(['ADMIN']), jsonBody(sectionInputSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    const settings = await loadSettings(db);
    assertAllEnabledLocales(settings.enabledLocales, input.translations);

    const [existing] = await db.select({ id: s.id }).from(s).where(eq(s.key, input.key)).limit(1);
    if (existing) apiError(409, 'SECTION_KEY_TAKEN', `Section key "${input.key}" already exists`);
    await assertSlugsFree(db, input.translations);

    const id = crypto.randomUUID();
    await db.batch([
      db.insert(s).values({ id, key: input.key, icon: input.icon, sortOrder: input.sortOrder }),
      ...upsertTranslations(db, id, input.translations),
      markSiteChanged(db),
    ]);
    return c.json({ id }, 201);
  })
  .put('/:id', requireAdmin(['ADMIN']), jsonBody(sectionUpdateSchema), async (c) => {
    const db = c.var.db;
    const id = c.req.param('id');
    const input = c.req.valid('json');

    const [section] = await db.select().from(s).where(eq(s.id, id)).limit(1);
    if (!section) apiError(404, 'SECTION_NOT_FOUND', 'Section not found');

    const currentRows = await db.select().from(st).where(eq(st.sectionId, id));
    const merged: Translations = Object.fromEntries(
      currentRows.map((t) => [t.locale, { slug: t.slug, name: t.name, description: t.description }]),
    );
    Object.assign(merged, input.translations);
    const settings = await loadSettings(db);
    assertAllEnabledLocales(settings.enabledLocales, merged);

    // El slug de una sección se bloquea en los idiomas donde tiene posts publicados.
    const locked = await publishedLocales(db, id);
    for (const [locale, translation] of Object.entries(input.translations)) {
      const before = currentRows.find((t) => t.locale === locale);
      if (translation && before && before.slug !== translation.slug && locked.has(locale)) {
        apiError(409, 'SLUG_LOCKED', `Slug is locked in ${locale}: the section has published posts`, { locale });
      }
    }
    await assertSlugsFree(db, input.translations, id);

    await db.batch([
      db.update(s).set({ icon: input.icon, sortOrder: input.sortOrder }).where(eq(s.id, id)),
      ...upsertTranslations(db, id, input.translations),
      markSiteChanged(db),
    ]);
    return c.json({ id });
  })
  .delete('/:id', requireAdmin(['ADMIN']), async (c) => {
    const db = c.var.db;
    const id = c.req.param('id');
    const [section] = await db.select({ id: s.id }).from(s).where(eq(s.id, id)).limit(1);
    if (!section) apiError(404, 'SECTION_NOT_FOUND', 'Section not found');

    const [posts] = await db.select({ total: count() }).from(schema.posts).where(eq(schema.posts.sectionId, id));
    if ((posts?.total ?? 0) > 0) apiError(409, 'SECTION_HAS_POSTS', 'Move or delete its posts first');

    await db.batch([db.delete(s).where(eq(s.id, id)), markSiteChanged(db)]);
    return c.json({ id });
  });

