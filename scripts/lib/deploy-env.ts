import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { z } from 'zod';

/** Raíz del repositorio. */
export const ROOT = fileURLToPath(new URL('../../', import.meta.url).href);

export const DEPLOY_ENV_FILE = fileURLToPath(new URL('../../.env.deploy', import.meta.url).href);

/** Secretos de producción, que se suben con la API en `prod:api:deploy`. */
export const DEPLOY_SECRETS_FILE = fileURLToPath(new URL('../../.env.secrets', import.meta.url).href);

/**
 * Identificadores de la base y el bucket simulados en local. No corresponden a
 * ningún recurso real: solo nombran el estado guardado en `apps/api/.cloudflare/`.
 */
export const LOCAL_RESOURCES = {
  d1DatabaseId: '00000000-0000-4000-8000-000000000000',
  d1DatabaseName: 'local-db',
  r2BucketName: 'local-media',
  workerName: 'local-api',
} as const;

const domain = z
  .string()
  .regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Debe ser un nombre de dominio, sin https://');

const deployEnvSchema = z.object({
  CLOUDFLARE_ACCOUNT_ID: z.string().regex(/^[0-9a-f]{32}$/, 'ID de cuenta de 32 caracteres'),
  D1_DATABASE_NAME: z.string().min(1),
  D1_DATABASE_ID: z.uuid(),
  R2_BUCKET_NAME: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  API_WORKER_NAME: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  API_DOMAIN: domain,
  MEDIA_DOMAIN: domain,
  WEB_DOMAIN: domain,
  ADMIN_DOMAIN: domain,
  GOOGLE_CLIENT_ID: z.string().min(1),
  PAGES_BUILD_LIMIT: z.coerce.number().int().positive().default(500),
});

export type DeployEnv = z.output<typeof deployEnvSchema>;

/** Lee y valida `.env.deploy`. Falla con un mensaje claro si falta o está incompleto. */
export function readDeployEnv(): DeployEnv {
  if (!existsSync(DEPLOY_ENV_FILE)) {
    throw new Error(
      'No existe .env.deploy. Cópialo desde .env.deploy.example y llena los datos de la instalación.',
    );
  }
  const parsed = deployEnvSchema.safeParse(parseEnv(readFileSync(DEPLOY_ENV_FILE, 'utf8')));
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`.env.deploy no es válido:\n${problems}`);
  }
  return parsed.data;
}
