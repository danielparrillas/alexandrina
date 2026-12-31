import { cors } from 'hono/cors';
import type { AppEnv } from '../types.ts';

/** `/admin/*` y `/auth/admin/*`: solo ADMIN_ORIGIN, con credenciales. Nunca `*`. */
export const adminCors = cors({
  origin: (origin, c: { env: AppEnv['Bindings'] }) => (origin === c.env.ADMIN_ORIGIN ? origin : null),
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
  maxAge: 600,
});

/**
 * Las rutas `/public/*` se consultan al compilar y no necesitan CORS. La
 * excepción es `GET /public/settings`, para el nombre y el logo del acceso al panel.
 */
export const publicSettingsCors = cors({
  origin: (origin, c: { env: AppEnv['Bindings'] }) => (origin === c.env.ADMIN_ORIGIN ? origin : null),
  allowMethods: ['GET'],
  maxAge: 600,
});
