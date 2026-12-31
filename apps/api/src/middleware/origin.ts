import { createMiddleware } from 'hono/factory';
import { apiError } from '../lib/errors.ts';
import type { AppEnv } from '../types.ts';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CORS por sí solo no evita CSRF: en POST, PUT, PATCH y DELETE se exige que el
 * encabezado `Origin` sea exactamente ADMIN_ORIGIN.
 */
export const requireAdminOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (UNSAFE_METHODS.has(c.req.method) && c.req.header('Origin') !== c.env.ADMIN_ORIGIN) {
    apiError(403, 'INVALID_ORIGIN', 'Origin not allowed');
  }
  await next();
});
