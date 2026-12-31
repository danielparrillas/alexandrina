import { Hono } from 'hono';
import { apiError } from '../lib/errors.ts';
import type { AppEnv } from '../types.ts';

/**
 * Solo en local: R2 no tiene dominio público, así que la API sirve los archivos.
 * En producción se sirven desde el dominio de R2 (MEDIA_URL) y esta ruta responde 404.
 */
export const devMediaRoutes = new Hono<AppEnv>().get('/:key', async (c) => {
  if (c.env.ENVIRONMENT !== 'development') apiError(404, 'NOT_FOUND', 'Not found');
  const object = await c.env.MEDIA_BUCKET.get(c.req.param('key'));
  if (!object) apiError(404, 'NOT_FOUND', 'Not found');

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  return new Response(object.body, { headers });
});
