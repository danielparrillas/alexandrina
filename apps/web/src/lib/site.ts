import { LOCALES, isLocale, type Locale } from '@repo/shared/locales';
import { MEDIA_URL, SITE_URL } from 'astro:env/server';
import { messages, type Messages } from '../messages/index.ts';
import { fetchAllPosts, fetchSections, fetchSettings, type PublicPost, type PublicSection, type PublicSettings } from './api.ts';

export type { PublicPost, PublicSection, PublicSettings };

export type SiteData = {
  settings: PublicSettings;
  /** Idiomas activos, con el principal primero. */
  locales: Locale[];
  defaultLocale: Locale;
  sections: Record<string, PublicSection[]>;
  posts: Record<string, PublicPost[]>;
};

let cached: Promise<SiteData> | undefined;

/** Lee toda la API una sola vez por compilación. */
export function loadSite(): Promise<SiteData> {
  cached ??= (async () => {
    const settings = await fetchSettings();
    const defaultLocale = settings.defaultLocale;
    const locales = [defaultLocale, ...settings.enabledLocales.filter((code) => code !== defaultLocale)];
    const entries = await Promise.all(
      locales.map(async (locale) => {
        const [sections, posts] = await Promise.all([fetchSections(locale), fetchAllPosts(locale)]);
        return { locale, sections, posts };
      }),
    );
    return {
      settings,
      locales,
      defaultLocale,
      sections: Object.fromEntries(entries.map((entry) => [entry.locale, entry.sections])),
      posts: Object.fromEntries(entries.map((entry) => [entry.locale, entry.posts])),
    };
  })();
  return cached;
}

/** Valor del parámetro `[...locale]`: vacío para el idioma principal. */
export function localeParam(site: SiteData, locale: Locale): string | undefined {
  return locale === site.defaultLocale ? undefined : locale;
}

/** Idioma de la página a partir del parámetro `[...locale]`. */
export function localeFromParam(site: SiteData, param: string | undefined): Locale {
  if (param === undefined) return site.defaultLocale;
  if (isLocale(param) && site.locales.includes(param)) return param;
  throw new Error(`Idioma desconocido en la ruta: ${param}`);
}

export function t(locale: Locale): Messages {
  return messages[locale];
}

export function localeName(locale: Locale): string {
  return LOCALES[locale].name;
}

/** Texto de la configuración en el idioma pedido, o en el principal si falta. */
export function localized(
  site: SiteData,
  text: Partial<Record<Locale, string>> | undefined,
  locale: Locale,
): string | undefined {
  return text?.[locale] ?? text?.[site.defaultLocale];
}

/** El sitio como editor de sus páginas, para los datos estructurados. */
export function siteIdentity(site: SiteData, locale: Locale): { name: string; url: string; logo: string | undefined } {
  return {
    name: localized(site, site.settings.siteName, locale) ?? '',
    url: absoluteUrl(homePath(site, locale)),
    logo: site.settings.logo ? mediaUrl(site.settings.logo) : undefined,
  };
}

// Direcciones: el idioma principal va sin prefijo, los demás con su código.

function prefix(site: SiteData, locale: Locale): string {
  return locale === site.defaultLocale ? '' : `/${locale}`;
}

export function homePath(site: SiteData, locale: Locale): string {
  return prefix(site, locale) || '/';
}

export function sectionPath(site: SiteData, locale: Locale, sectionSlug: string): string {
  return `${prefix(site, locale)}/${sectionSlug}`;
}

export function aboutPath(site: SiteData, locale: Locale): string {
  return `${prefix(site, locale)}/${LOCALES[locale].aboutSlug}`;
}

/**
 * Idiomas con página «Acerca de»: solo los que tienen su propio texto, como los posts
 * sin traducir, que no tienen página en ese idioma.
 */
export function aboutLocales(site: SiteData): Locale[] {
  return site.locales.filter((locale) => site.settings.about?.[locale]);
}

export function postPath(site: SiteData, locale: Locale, sectionSlug: string, slug: string): string {
  return `${prefix(site, locale)}/${sectionSlug}/${slug}`;
}

const siteBase = SITE_URL.replace(/\/+$/, '');
const mediaBase = MEDIA_URL.replace(/\/+$/, '');

export function absoluteUrl(path: string): string {
  return path === '/' ? `${siteBase}/` : `${siteBase}${path}`;
}

export function mediaUrl(key: string): string {
  return `${mediaBase}/${key}`;
}

export { mediaBase };

/** Otra versión de la página actual en un idioma. */
export type PageLink = { locale: Locale; path: string };

/**
 * Traducciones publicadas de la página (para `hreflang`) y destino del selector
 * en cada idioma. Si una página no existe en un idioma, el selector lleva a `fallback`.
 */
export type PageLanguages = {
  translations: PageLink[];
  switcher: PageLink[];
};

export function pageLanguages(
  site: SiteData,
  translations: PageLink[],
  fallback: (locale: Locale) => string,
): PageLanguages {
  return {
    translations,
    switcher: site.locales.map((locale) => ({
      locale,
      path: translations.find((link) => link.locale === locale)?.path ?? fallback(locale),
    })),
  };
}

/** Formato regional del idioma (`es-SV`): fechas, y `og:locale` en los metadatos. */
export function regionalFormat(site: SiteData, locale: Locale): string {
  return site.settings.regionalFormats[locale] ?? LOCALES[locale].regionalFormat;
}

export function formatDate(site: SiteData, locale: Locale, iso: string): string {
  const format = regionalFormat(site, locale);
  return new Intl.DateTimeFormat(format, { dateStyle: 'long', timeZone: site.settings.timeZone }).format(new Date(iso));
}

/** Número de sección con dos cifras: 01, 02… */
export function sectionNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function findSection(site: SiteData, locale: Locale, key: string): PublicSection | undefined {
  return site.sections[locale]?.find((section) => section.key === key);
}
