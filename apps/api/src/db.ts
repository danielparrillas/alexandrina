import * as schema from '@repo/shared/db';
import { drizzle } from 'drizzle-orm/d1';

export function createDb(env: Env) {
  return drizzle(env.DB, { schema });
}

export type Db = ReturnType<typeof createDb>;

export { schema };
