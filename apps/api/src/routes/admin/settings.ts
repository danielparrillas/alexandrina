import { SINGLETON_ID } from '@repo/shared/db';
import { LOCALE_CODES, type Locale } from '@repo/shared/locales';
import { siteSettingsSchema, type SiteSettings } from '@repo/shared/schemas';
import { and, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema, type Db } from '../../db.ts';
import { apiError } from '../../lib/errors.ts';
import { loadSettings } from '../../lib/settings.ts';
import { markSiteChanged } from '../../lib/site-publish.ts';
import { jsonBody } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

/** Secciones a las que les falta cada idioma. Activar un idioma exige que no falte en ninguna. */
async function sectionsMissingLocales(db: Db, locales: readonly Locale[]) {
  const sections = await db.select({ id: schema.sections.id, key: schema.sections.key }).from(schema.sections);
  const translations = await db
    .select({ sectionId: schema.sectionTranslations.sectionId, locale: schema.sectionTranslations.locale })
    .from(schema.sectionTranslations);
  const missing: Partial<Record<Locale, string[]>> = {};
  for (const locale of locales) {
    const keys = sections
      .filter((s) => !translations.some((t) => t.sectionId === s.id && t.locale === locale))
      .map((s) => s.key);
    if (keys.length > 0) missing[locale] = keys;
  }
  return missing;
}

async function isFirstPublished(db: Db) {
  const [state] = await db
    .select({ lastPublishedAt: schema.siteState.lastPublishedAt })
    .from(schema.siteState)
    .where(eq(schema.siteState.id, SINGLETON_ID))
    .limit(1);
  return Boolean(state?.lastPublishedAt);
}

async function assertImages(db: Db, settings: SiteSettings) {
  const keys = [settings.logo, settings.favicon, settings.ogImage].filter((key): key is string => Boolean(key));
  if (keys.length === 0) return;
  const found = await db
    .select({ key: schema.media.key })
    .from(schema.media)
    .where(and(inArray(schema.media.key, keys), eq(schema.media.kind, 'IMAGE')));
  const missing = keys.filter((key) => !found.some((row) => row.key === key));
  if (missing.length > 0) apiError(400, 'MEDIA_NOT_FOUND', 'Image not found in the media library', { keys: missing });
}

export const adminSettingsRoutes = new Hono<AppEnv>()
  .use(requireAdmin(['ADMIN']))
  .get('/', async (c) => {
    const db = c.var.db;
    const settings = await loadSettings(db);
    return c.json({
      settings,
      firstPublished: await isFirstPublished(db),
      // Para que el panel liste las secciones que faltan antes de activar un idioma.
      missingSectionTranslations: await sectionsMissingLocales(db, LOCALE_CODES),
    });
  })
  .put('/', jsonBody(siteSettingsSchema), async (c) => {
    const db = c.var.db;
    const next = c.req.valid('json');
    const current = await loadSettings(db);

    if (next.defaultLocale !== current.defaultLocale && (await isFirstPublished(db))) {
      apiError(409, 'DEFAULT_LOCALE_LOCKED', 'The default locale cannot change after the first publication');
    }

    const activated = next.enabledLocales.filter((locale) => !current.enabledLocales.includes(locale));
    if (activated.length > 0) {
      const missing = await sectionsMissingLocales(db, activated);
      if (Object.keys(missing).length > 0) {
        apiError(409, 'LOCALE_MISSING_SECTIONS', 'Some sections are missing this locale', { missing });
      }
    }
    await assertImages(db, next);

    const changed = JSON.stringify(next) !== JSON.stringify(current);
    if (changed) {
      await db.batch([
        db
          .insert(schema.siteSettings)
          .values({ id: SINGLETON_ID, data: next, updatedBy: c.var.user.id, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: schema.siteSettings.id,
            set: { data: next, updatedBy: c.var.user.id, updatedAt: new Date() },
          }),
        markSiteChanged(db),
      ]);
    }

    // Desactivar un idioma conserva sus traducciones, pero sus páginas dejarán de existir.
    const deactivated = current.enabledLocales.filter((locale) => !next.enabledLocales.includes(locale));
    return c.json({ settings: next, warnings: { deactivatedLocales: deactivated } });
  });
