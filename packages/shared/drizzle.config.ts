import { defineConfig } from 'drizzle-kit';

// Solo genera SQL. Las migraciones se aplican con `cf d1 migrations apply`
// desde `pnpm db:migrate` (local) o `pnpm prod:db:migrate` (producción).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
});
