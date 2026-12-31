import { ADMIN_ROLES, type AdminRole } from '@repo/shared/schemas';
import { createMiddleware } from 'hono/factory';
import { apiError } from '../lib/errors.ts';
import type { AppEnv } from '../types.ts';

function isRole(value: unknown): value is AdminRole {
  return typeof value === 'string' && (ADMIN_ROLES as readonly string[]).includes(value);
}

/**
 * Valida la sesión y que el usuario siga activo. Con `roles`, además exige uno
 * de ellos. Ocultar opciones en el panel es solo una comodidad: el permiso real
 * se comprueba aquí.
 */
export const requireAdmin = (roles?: readonly AdminRole[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const session = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) apiError(401, 'UNAUTHORIZED', 'Sign in required');

    const { user } = session;
    if (user.isActive !== true || !isRole(user.role)) apiError(401, 'UNAUTHORIZED', 'Account inactive');
    if (roles && !roles.includes(user.role)) apiError(403, 'FORBIDDEN', 'Insufficient role');

    c.set('user', {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      role: user.role,
      isActive: user.isActive,
    });
    await next();
  });
