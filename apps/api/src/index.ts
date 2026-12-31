import type { ApiErrorBody } from '@repo/shared/schemas';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createAdminAuth } from './auth/admin.ts';
import { createDb } from './db.ts';
import { ApiException, errorResponse } from './lib/errors.ts';
import { adminCors, publicSettingsCors } from './middleware/cors.ts';
import { requireAdminOrigin } from './middleware/origin.ts';
import { adminMediaRoutes } from './routes/admin/media.ts';
import { adminPostsRoutes } from './routes/admin/posts.ts';
import { adminSectionsRoutes } from './routes/admin/sections.ts';
import { adminSettingsRoutes } from './routes/admin/settings.ts';
import { adminSiteRoutes } from './routes/admin/site.ts';
import { adminUsersRoutes } from './routes/admin/users.ts';
import { devMediaRoutes } from './routes/media.ts';
import { publicPostsRoutes } from './routes/public/posts.ts';
import { publicSectionsRoutes } from './routes/public/sections.ts';
import { publicSettingsRoutes } from './routes/public/settings.ts';
import type { AppEnv } from './types.ts';

// Las rutas se encadenan para que AppType conserve la inferencia del cliente `hc`.
const app = new Hono<AppEnv>()
  .use(async (c, next) => {
    c.set('db', createDb(c.env));
    c.set('auth', createAdminAuth(c.env));
    await next();
  })
  .use('/auth/admin/*', adminCors, requireAdminOrigin)
  .use('/admin/*', adminCors, requireAdminOrigin)
  .use('/public/settings', publicSettingsCors)
  .on(['GET', 'POST'], '/auth/admin/*', (c) => c.var.auth.handler(c.req.raw))
  .route('/public/settings', publicSettingsRoutes)
  .route('/public/sections', publicSectionsRoutes)
  .route('/public/posts', publicPostsRoutes)
  .route('/admin/settings', adminSettingsRoutes)
  .route('/admin/sections', adminSectionsRoutes)
  .route('/admin/posts', adminPostsRoutes)
  .route('/admin/media', adminMediaRoutes)
  .route('/admin/users', adminUsersRoutes)
  .route('/admin/site', adminSiteRoutes)
  .route('/media', devMediaRoutes)
  .notFound((c) => c.json<ApiErrorBody>({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404))
  .onError((err, c) => {
    if (err instanceof ApiException) return errorResponse(c, err);
    if (err instanceof HTTPException) {
      return c.json<ApiErrorBody>({ error: { code: 'BAD_REQUEST', message: err.message } }, err.status);
    }
    console.error(err);
    return c.json<ApiErrorBody>({ error: { code: 'INTERNAL', message: 'Internal error' } }, 500);
  });

export type AppType = typeof app;

export default app satisfies ExportedHandler<Env>;
