import { z } from 'zod';
import { localeSchema } from '../locales.ts';
import { slugSchema } from './sections.ts';
import { mediaKeySchema } from './settings.ts';

export const POST_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

/** Una traducción de un post. Cada idioma se publica por separado. */
export const postTranslationInputSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(1).max(200),
  excerpt: z.string().trim().max(500),
  /** Markdown. */
  content: z.string().max(200_000),
  coverAlt: z.string().trim().max(300).nullable().default(null),
  status: z.enum(POST_STATUSES).default('DRAFT'),
});

/** Firma opcional, igual en todos los idiomas. Vacía equivale a sin autor. */
export const postAuthorSchema = z
  .string()
  .trim()
  .max(100)
  .nullable()
  .transform((value) => value || null);

export type PostTranslationInput = z.output<typeof postTranslationInputSchema>;

export const postCreateSchema = z.object({
  sectionId: z.string().min(1),
  author: postAuthorSchema.default(null),
  coverImage: mediaKeySchema.nullable().default(null),
  translations: z
    .partialRecord(localeSchema, postTranslationInputSchema)
    .refine((value) => Object.keys(value).length > 0, 'Falta al menos un idioma'),
});

/** Campos comunes a todos los idiomas. */
export const postUpdateSchema = z.object({
  sectionId: z.string().min(1),
  author: postAuthorSchema,
  coverImage: mediaKeySchema.nullable(),
});

export const postListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  /** Solo los posts que no tienen traducción en este idioma. */
  missing: localeSchema.optional(),
  sectionId: z.string().optional(),
  q: z.string().trim().max(100).optional(),
});

export const publicPostsQuerySchema = z.object({
  /** Se valida contra los idiomas activos en la API (LOCALE_INACTIVE). */
  locale: z.string().max(10).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  /** `key` de la sección. */
  section: z.string().optional(),
});
