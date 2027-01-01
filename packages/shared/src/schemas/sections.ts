import { z } from 'zod';
import { LOCALE_CODES, LOCALES, localeSchema } from '../locales.ts';
import { sectionIconSchema } from '../icons.ts';

/** Rutas propias del sitio que no pueden usarse como `slug` de sección. */
export const RESERVED_SECTION_SLUGS = ['404', 'sitemap'] as const;

const reserved = new Set<string>([
  ...LOCALE_CODES,
  ...RESERVED_SECTION_SLUGS,
  ...LOCALE_CODES.map((code) => LOCALES[code].aboutSlug),
]);

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones');

export const sectionSlugSchema = slugSchema.refine(
  (slug) => !reserved.has(slug),
  'Ese slug está reservado',
);

/** Identificador estable de una sección, usado al importar. */
export const sectionKeySchema = slugSchema;

export const sectionTranslationSchema = z.object({
  slug: sectionSlugSchema,
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(300),
});

export type SectionTranslationInput = z.output<typeof sectionTranslationSchema>;

export const sectionTranslationsSchema = z
  .partialRecord(localeSchema, sectionTranslationSchema)
  .refine((translations) => Object.keys(translations).length > 0, 'Falta al menos un idioma');

export const sectionInputSchema = z.object({
  key: sectionKeySchema,
  icon: sectionIconSchema,
  sortOrder: z.number().int().min(0).max(10_000),
  translations: sectionTranslationsSchema,
});

export type SectionInput = z.output<typeof sectionInputSchema>;

/** Editar una sección: la `key` no cambia, porque identifica la sección al importar. */
export const sectionUpdateSchema = sectionInputSchema.omit({ key: true });
