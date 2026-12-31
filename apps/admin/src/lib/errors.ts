import { ApiError } from './api.ts';
import { i18n } from './i18n.svelte.ts';

/** Texto del error en el idioma del panel. La API devuelve un `code`; su `message` es solo para depurar. */
export function errorText(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'INTERNAL';
  return i18n.t.errors[code];
}

type Issue = { path: string; message: string };

/** Rutas de los campos con error de validación (por ejemplo, `translations.es.slug`). */
export function invalidFields(error: unknown): Set<string> {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION' || !Array.isArray(error.details)) return new Set();
  return new Set((error.details as Issue[]).map((issue) => issue.path));
}
