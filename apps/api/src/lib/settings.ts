import { SINGLETON_ID } from '@repo/shared/db';
import { isLocale, type Locale } from '@repo/shared/locales';
import { readSiteSettings, type SiteSettings } from '@repo/shared/schemas';
import { eq } from 'drizzle-orm';
import { schema, type Db } from '../db.ts';
import { apiError } from './errors.ts';

/** Configuración guardada combinada con los valores por defecto. */
export async function loadSettings(db: Db): Promise<SiteSettings> {
  const [row] = await db
    .select({ data: schema.siteSettings.data })
    .from(schema.siteSettings)
    .where(eq(schema.siteSettings.id, SINGLETON_ID))
    .limit(1);
  return readSiteSettings(row?.data ?? {});
}

/** Exige un idioma activo en la configuración; si no, responde 400 LOCALE_INACTIVE. */
export function requireActiveLocale(settings: SiteSettings, locale: string | undefined): Locale {
  if (!locale || !isLocale(locale) || !settings.enabledLocales.includes(locale)) {
    apiError(400, 'LOCALE_INACTIVE', `Locale "${locale ?? ''}" is not active`);
  }
  return locale;
}
