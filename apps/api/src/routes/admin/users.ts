import { userCreateSchema, userUpdateSchema } from '@repo/shared/schemas';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { Hono } from 'hono';
import { schema } from '../../db.ts';
import { apiError } from '../../lib/errors.ts';
import { jsonBody } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

const u = schema.adminUsers;

const publicFields = {
  id: u.id,
  name: u.name,
  email: u.email,
  image: u.image,
  role: u.role,
  isActive: u.isActive,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
};

export const adminUsersRoutes = new Hono<AppEnv>()
  .use(requireAdmin(['ADMIN']))
  .get('/', async (c) => {
    const items = await c.var.db.select(publicFields).from(u).orderBy(asc(u.name));
    return c.json({ items });
  })
  /**
   * Autoriza un correo de Google. La persona ya puede entrar: no hay contraseñas
   * ni invitaciones. emailVerified: true permite que Better Auth vincule su
   * cuenta de Google en el primer acceso; solo un ADMIN puede crear usuarios.
   */
  .post('/', jsonBody(userCreateSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    const [existing] = await db.select({ id: u.id }).from(u).where(eq(u.email, input.email)).limit(1);
    if (existing) apiError(409, 'EMAIL_TAKEN', 'A user with this email already exists');

    const [created] = await db
      .insert(u)
      .values({ ...input, emailVerified: true, isActive: true })
      .returning(publicFields);
    return c.json(created, 201);
  })
  .patch('/:id', jsonBody(userUpdateSchema), async (c) => {
    const db = c.var.db;
    const input = c.req.valid('json');
    const [user] = await db.select(publicFields).from(u).where(eq(u.id, c.req.param('id'))).limit(1);
    if (!user) apiError(404, 'NOT_FOUND', 'User not found');

    // No se puede desactivar ni degradar al último ADMIN activo.
    const losesAdmin =
      user.role === 'ADMIN' && user.isActive && (input.isActive === false || (input.role !== undefined && input.role !== 'ADMIN'));
    if (losesAdmin) {
      const [others] = await db
        .select({ total: count() })
        .from(u)
        .where(and(eq(u.role, 'ADMIN'), eq(u.isActive, true), ne(u.id, user.id)));
      if ((others?.total ?? 0) === 0) apiError(409, 'LAST_ADMIN', 'There must be at least one active ADMIN');
    }

    // Las bajas no eliminan al usuario (se conserva la autoría): se desactiva y se borran sus sesiones.
    const deactivating = input.isActive === false && user.isActive;
    await db.batch([
      db.update(u).set({ ...input, updatedAt: new Date() }).where(eq(u.id, user.id)),
      ...(deactivating ? [db.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, user.id))] : []),
    ]);

    const [updated] = await db.select(publicFields).from(u).where(eq(u.id, user.id)).limit(1);
    return c.json(updated);
  });
