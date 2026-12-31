/**
 * Códigos de error de la API: `{ error: { code, message } }`. El panel traduce
 * según `code` (cada código necesita su texto en cada idioma del panel);
 * `message` es solo para depurar.
 */
export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'INVALID_ORIGIN',
  'INTERNAL',
  'LOCALE_INACTIVE',
  'LOCALE_MISSING_SECTIONS',
  'DEFAULT_LOCALE_LOCKED',
  'SLUG_TAKEN',
  'SLUG_LOCKED',
  'SECTION_LOCKED',
  'SECTION_NOT_FOUND',
  'SECTION_HAS_POSTS',
  'SECTION_KEY_TAKEN',
  'MEDIA_NOT_FOUND',
  'MEDIA_IN_USE',
  'MEDIA_TYPE_NOT_ALLOWED',
  'MEDIA_TOO_LARGE',
  'MEDIA_SIGNATURE_MISMATCH',
  'MEDIA_LENGTH_REQUIRED',
  'EMAIL_TAKEN',
  'LAST_ADMIN',
  'PUBLISH_NOT_CONFIGURED',
  'PUBLISH_FAILED',
  'PUBLISH_TOO_SOON',
  'BUILD_LIMIT_REACHED',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiErrorBody = { error: { code: ApiErrorCode; message: string; details?: unknown } };
