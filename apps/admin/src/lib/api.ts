import { PUBLIC_API_URL, PUBLIC_MEDIA_URL } from '$app/env/public';
import type { AppType } from '@repo/api/client';
import type { ApiErrorBody, ApiErrorCode } from '@repo/shared/schemas';
import { hc } from 'hono/client';

export const API_URL = PUBLIC_API_URL;
export const MEDIA_URL = PUBLIC_MEDIA_URL;

/**
 * Cliente `hc<AppType>` de la API. La cookie de sesión viaja con
 * `credentials: 'include'`.
 */
export const api = hc<AppType>(API_URL, { init: { credentials: 'include' } });

/** Error de la API con su código, para traducirlo en el panel. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'NETWORK',
    readonly details?: unknown,
  ) {
    super(code);
  }
}

type JsonResponse<T> = { ok: boolean; status: number; json(): Promise<T> };

let onUnauthorized: () => void = () => undefined;

/** El layout lo usa para volver a /login cuando la sesión termina. */
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

/** Espera la respuesta y devuelve su JSON, o lanza ApiError si no es 2xx. */
export async function unwrap<T>(request: Promise<JsonResponse<T>>): Promise<Exclude<T, ApiErrorBody>> {
  let response: JsonResponse<T>;
  try {
    response = await request;
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!response.ok) {
    if (response.status === 401) onUnauthorized();
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(response.status, body?.error?.code ?? 'INTERNAL', body?.error?.details);
  }
  return (await response.json()) as Exclude<T, ApiErrorBody>;
}

export function mediaUrl(key: string): string {
  return `${MEDIA_URL}/${key}`;
}
