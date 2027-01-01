import { SINGLETON_ID } from '@repo/shared/db';
import { LOCALE_CODES, type Locale } from '@repo/shared/locales';
import { extractMediaKeys } from '@repo/shared/markdown';
import { siteAboutInputSchema, siteSettingsSchema, type SiteSettings } from '@repo/shared/schemas';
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

/** Los archivos que enlaza el Markdown de «Acerca de» deben existir en la biblioteca. */
async function assertAboutMedia(db: Db, about: SiteSettings['about']) {
  const keys = [...new Set(Object.values(about ?? {}).flatMap((content) => extractMediaKeys(content)))];
  if (keys.length === 0) return;
  const found = await db.select({ key: schema.media.key }).from(schema.media).where(inArray(schema.media.key, keys));
  const missing = keys.filter((key) => !found.some((row) => row.key === key));
  if (missing.length > 0) apiError(400, 'MEDIA_NOT_FOUND', 'File not found in the media library', { keys: missing });
}

async function saveSettings(db: Db, userId: string, data: SiteSettings) {
  await db.batch([
    db
      .insert(schema.siteSettings)
      .values({ id: SINGLETON_ID, data, updatedBy: userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: schema.siteSettings.id,
        set: { data, updatedBy: userId, updatedAt: new Date() },
      }),
    markSiteChanged(db),
  ]);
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
    const current = await loadSettings(db);
    // «Acerca de» tiene su propio apartado: guardar la configuración nunca lo pisa.
    const next: SiteSettings = { ...c.req.valid('json'), about: current.about };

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

    if (JSON.stringify(next) !== JSON.stringify(current)) await saveSettings(db, c.var.user.id, next);

    // Desactivar un idioma conserva sus traducciones, pero sus páginas dejarán de existir.
    const deactivated = current.enabledLocales.filter((locale) => !next.enabledLocales.includes(locale));
    return c.json({ settings: next, warnings: { deactivatedLocales: deactivated } });
  })
  .put('/about', jsonBody(siteAboutInputSchema), async (c) => {
    const db = c.var.db;
    const current = await loadSettings(db);
    const about = c.req.valid('json').about;
    const next: SiteSettings = { ...current, about: about && Object.keys(about).length > 0 ? about : undefined };
    if (next.about && !next.about[current.defaultLocale]) {
      apiError(400, 'VALIDATION', 'Datos no válidos', [
        { path: `about.${current.defaultLocale}`, message: 'Si se usa, es obligatorio en el idioma principal' },
      ]);
    }
    await assertAboutMedia(db, next.about);

    if (JSON.stringify(next.about) !== JSON.stringify(current.about)) await saveSettings(db, c.var.user.id, next);
    return c.json({ about: next.about ?? {} });
  });
