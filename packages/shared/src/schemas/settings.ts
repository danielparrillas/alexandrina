import { z } from 'zod';
import { LOCALES, LOCALE_CODES, localeSchema, type Locale } from '../locales.ts';

/** Texto guardado por idioma: `{ "es": "Mi sitio", "en": "My site" }`. */
export const localizedTextSchema = (max: number) =>
  z.partialRecord(localeSchema, z.string().trim().min(1).max(max));

export type LocalizedText = Partial<Record<Locale, string>>;

/** Clave de un archivo de `media`: `<uuid>.<extensión>`. */
export const mediaKeySchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/);

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((value) => value.toUpperCase());

const timeZoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, 'Zona horaria desconocida');

const regionalFormatSchema = z.string().refine((value) => {
  try {
    return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}, 'Formato regional desconocido');

const socialLinkSchema = z.object({
  network: z.string().trim().min(1).max(40),
  url: z.url({ protocol: /^https?$/ }).max(500),
});

const defaultRegionalFormats = Object.fromEntries(
  LOCALE_CODES.map((code) => [code, LOCALES[code].regionalFormat]),
) as Record<Locale, string>;

/** Campos de la configuración sin valores por defecto. Base del esquema completo y del de importación. */
const settingsFields = {
  siteName: localizedTextSchema(80),
  shortName: localizedTextSchema(30),
  tagline: localizedTextSchema(160),
  badge: localizedTextSchema(60),
  description: localizedTextSchema(300),
  logo: mediaKeySchema,
  favicon: mediaKeySchema,
  ogImage: mediaKeySchema,
  colorPrimary: hexColorSchema,
  colorAccent: hexColorSchema,
  defaultLocale: localeSchema,
  enabledLocales: z.array(localeSchema).min(1),
  regionalFormats: z.partialRecord(localeSchema, regionalFormatSchema),
  timeZone: timeZoneSchema,
  latestPostsCount: z.number().int().min(1).max(24),
  showSections: z.boolean(),
  contactEmail: z.email().max(254),
  socialLinks: z.array(socialLinkSchema).max(12),
  footerText: localizedTextSchema(300),
  copyrightHolder: z.string().trim().min(1).max(120),
  /** Página «Acerca de», en Markdown. Sin texto en un idioma, no hay página en ese idioma. */
  about: localizedTextSchema(50_000),
};

export const DEFAULT_SETTINGS = {
  siteName: { es: 'Mi sitio', en: 'My site' },
  shortName: { es: 'Mi sitio', en: 'My site' },
  description: { es: 'Publicaciones y novedades.', en: 'Posts and updates.' },
  colorPrimary: '#2563EB',
  colorAccent: '#64748B',
  defaultLocale: 'es' as Locale,
  enabledLocales: ['es', 'en'] as Locale[],
  regionalFormats: defaultRegionalFormats,
  timeZone: 'UTC',
  latestPostsCount: 6,
  showSections: true,
  socialLinks: [] as { network: string; url: string }[],
};

const LOCALIZED_REQUIRED = ['siteName', 'shortName', 'description'] as const;
const LOCALIZED_OPTIONAL = ['tagline', 'badge', 'footerText', 'about'] as const;

/**
 * Configuración completa. Cada campo tiene su valor por defecto: al leer se
 * combina lo guardado con esos valores, así que agregar un campo no requiere migración.
 */
export const siteSettingsSchema = z
  .object({
    siteName: settingsFields.siteName.default(DEFAULT_SETTINGS.siteName),
    shortName: settingsFields.shortName.default(DEFAULT_SETTINGS.shortName),
    tagline: settingsFields.tagline.optional(),
    badge: settingsFields.badge.optional(),
    description: settingsFields.description.default(DEFAULT_SETTINGS.description),
    logo: settingsFields.logo.optional(),
    favicon: settingsFields.favicon.optional(),
    ogImage: settingsFields.ogImage.optional(),
    colorPrimary: settingsFields.colorPrimary.default(DEFAULT_SETTINGS.colorPrimary),
    colorAccent: settingsFields.colorAccent.default(DEFAULT_SETTINGS.colorAccent),
    defaultLocale: settingsFields.defaultLocale.default(DEFAULT_SETTINGS.defaultLocale),
    enabledLocales: settingsFields.enabledLocales.default(DEFAULT_SETTINGS.enabledLocales),
    regionalFormats: settingsFields.regionalFormats
      .default({})
      .transform((stored) => ({ ...defaultRegionalFormats, ...stored })),
    timeZone: settingsFields.timeZone.default(DEFAULT_SETTINGS.timeZone),
    latestPostsCount: settingsFields.latestPostsCount.default(DEFAULT_SETTINGS.latestPostsCount),
    showSections: settingsFields.showSections.default(DEFAULT_SETTINGS.showSections),
    contactEmail: settingsFields.contactEmail.optional(),
    socialLinks: settingsFields.socialLinks.default(DEFAULT_SETTINGS.socialLinks),
    footerText: settingsFields.footerText.optional(),
    copyrightHolder: settingsFields.copyrightHolder.optional(),
    about: settingsFields.about.optional(),
  })
  .superRefine((settings, ctx) => {
    const enabled = new Set(settings.enabledLocales);
    if (enabled.size !== settings.enabledLocales.length) {
      ctx.addIssue({ code: 'custom', path: ['enabledLocales'], message: 'Idiomas repetidos' });
    }
    if (!enabled.has(settings.defaultLocale)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultLocale'],
        message: 'El idioma principal debe estar activo',
      });
    }
    for (const field of LOCALIZED_REQUIRED) {
      if (!settings[field][settings.defaultLocale]) {
        ctx.addIssue({
          code: 'custom',
          path: [field, settings.defaultLocale],
          message: 'Obligatorio en el idioma principal',
        });
      }
    }
    for (const field of LOCALIZED_OPTIONAL) {
      const value = settings[field];
      if (value && Object.keys(value).length > 0 && !value[settings.defaultLocale]) {
        ctx.addIssue({
          code: 'custom',
          path: [field, settings.defaultLocale],
          message: 'Si se usa, es obligatorio en el idioma principal',
        });
      }
    }
  });

export type SiteSettings = z.output<typeof siteSettingsSchema>;

/** Lee la configuración guardada combinándola con los valores por defecto. */
export function readSiteSettings(stored: unknown): SiteSettings {
  return siteSettingsSchema.parse(stored ?? {});
}

/** Guardar la página «Acerca de»: sin `about`, o vacío, el sitio deja de tenerla. */
export const siteAboutInputSchema = z.strictObject({ about: settingsFields.about.optional() });

export type SiteAboutInput = z.output<typeof siteAboutInputSchema>;

/** Solo los campos presentes, para actualizar parte de la configuración (importación). */
export const siteSettingsPatchSchema = z.strictObject(settingsFields).partial();

export type SiteSettingsPatch = z.output<typeof siteSettingsPatchSchema>;
