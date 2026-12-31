import type { Locale } from '@repo/shared/locales';
import type { ApiErrorCode } from '@repo/shared/schemas';
import { en } from './en.ts';
import { es } from './es.ts';

/**
 * Tipo común de los textos del panel, definido por `es.ts`. Si a un idioma le
 * falta una clave, o le sobra, `pnpm typecheck` falla. Para agregar un idioma,
 * crea su archivo con este tipo y súmalo a `messages`.
 */
export type Messages = typeof es;

export const messages = { es, en } satisfies Record<Locale, Messages>;

// Cada código de error de la API tiene su texto.
es.errors satisfies Record<ApiErrorCode | 'NETWORK', string>;
