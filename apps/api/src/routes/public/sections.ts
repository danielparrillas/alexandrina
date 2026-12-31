import { asc, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema } from '../../db.ts';
import { loadSettings, requireActiveLocale } from '../../lib/settings.ts';
import type { AppEnv } from '../../types.ts';

/** Secciones en un idioma activo, con el slug en los demás idiomas activos. */
export const publicSectionsRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const db = c.var.db;
  const settings = await loadSettings(db);
  const locale = requireActiveLocale(settings, c.req.query('locale'));

  const sections = await db.select().from(schema.sections).orderBy(asc(schema.sections.sortOrder), asc(schema.sections.key));
  const translations = await db
    .select()
    .from(schema.sectionTranslations)
    .where(inArray(schema.sectionTranslations.locale, settings.enabledLocales));

  const items = sections.flatMap((section) => {
    const own = translations.filter((t) => t.sectionId === section.id);
    const current = own.find((t) => t.locale === locale);
    if (!current) return [];
    return [
      {
        key: section.key,
        icon: section.icon,
        sortOrder: section.sortOrder,
        slug: current.slug,
        name: current.name,
        description: current.description,
        alternates: Object.fromEntries(own.filter((t) => t.locale !== locale).map((t) => [t.locale, t.slug])),
      },
    ];
  });

  return c.json({ locale, items });
});
