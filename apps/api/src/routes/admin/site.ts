import { Hono } from 'hono';
import { z } from 'zod';
import { getBuildsSummary } from '../../lib/pages-builds.ts';
import { getSiteStatus, publishSite } from '../../lib/site-publish.ts';
import { jsonBody } from '../../lib/validate.ts';
import { requireAdmin } from '../../middleware/require-admin.ts';
import type { AppEnv } from '../../types.ts';

const publishSchema = z.object({ force: z.boolean().default(false) }).default({ force: false });

export const adminSiteRoutes = new Hono<AppEnv>()
  // Todo el equipo ve si hay cambios sin publicar.
  .get('/status', requireAdmin(), async (c) => c.json(await getSiteStatus(c.var.db)))
  .get('/builds', requireAdmin(['ADMIN']), async (c) => c.json(await getBuildsSummary(c.env, c.var.db)))
  .post('/publish', requireAdmin(['ADMIN']), jsonBody(publishSchema), async (c) => {
    const { force } = c.req.valid('json');
    return c.json(await publishSite(c.env, c.var.db, c.var.user, force));
  });
