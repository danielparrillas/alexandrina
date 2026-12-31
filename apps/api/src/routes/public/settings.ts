import { Hono } from 'hono';
import { loadSettings } from '../../lib/settings.ts';
import type { AppEnv } from '../../types.ts';

/** La configuración completa: no contiene nada secreto. */
export const publicSettingsRoutes = new Hono<AppEnv>().get('/', async (c) => {
  return c.json(await loadSettings(c.var.db));
});
