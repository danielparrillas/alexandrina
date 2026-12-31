import type { ApiErrorBody, ApiErrorCode } from '@repo/shared/schemas';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Error con el formato único de la API: `{ error: { code, message } }`. */
export class ApiException extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ApiErrorCode;
  readonly details: unknown;

  constructor(status: ContentfulStatusCode, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function apiError(
  status: ContentfulStatusCode,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): never {
  throw new ApiException(status, code, message, details);
}

export function errorResponse(c: Context, error: ApiException): Response {
  const body: ApiErrorBody & { error: { details?: unknown } } = {
    error: { code: error.code, message: error.message },
  };
  if (error.details !== undefined) body.error.details = error.details;
  return c.json(body, error.status);
}
