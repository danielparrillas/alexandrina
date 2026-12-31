/**
 * Tipo de la API para el panel, precompilado a `dist/types/.../client.d.ts`
 * (`pnpm --filter @repo/api run client:types`), como recomienda Hono en un
 * monorepo: así el panel recibe solo la forma de las rutas, sin los tipos de
 * Workers. Solo exporta tipos; el panel nunca importa código de la API.
 */
export type { AppType } from './index.ts';
