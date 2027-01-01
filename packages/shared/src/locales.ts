import { z } from 'zod';

/**
 * Idiomas que admite el producto. Para agregar uno: una entrada aquí y un
 * archivo de textos en `apps/web/src/messages` y otro en `apps/admin/src/lib/messages`.
 * No requiere migraciones: la columna `locale` es `text` y se valida con Zod.
 * `aboutSlug` es la dirección de la página «Acerca de» en ese idioma; ninguna sección puede usarla.
 */
export const LOCALES = {
  es: { name: 'Español', regionalFormat: 'es', aboutSlug: 'acerca-de' },
  en: { name: 'English', regionalFormat: 'en-US', aboutSlug: 'about' },
} as const satisfies Record<string, { name: string; regionalFormat: string; aboutSlug: string }>;

export type Locale = keyof typeof LOCALES;

export const LOCALE_CODES = Object.keys(LOCALES) as [Locale, ...Locale[]];

export const localeSchema = z.enum(LOCALE_CODES);

export function isLocale(value: string): value is Locale {
  return Object.hasOwn(LOCALES, value);
}
