import { bindings, defineConfig } from 'cf/config';
import { LOCAL_RESOURCES, readDeployEnv } from '../../scripts/lib/deploy-env.ts';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

const compatibilityDate = '2026-12-01';
const compatibilityFlags = ['nodejs_compat'];

/** Secretos: en local salen de `.dev.vars`; en producción se suben con `--secrets-file`. */
const secrets = {
  ADMIN_AUTH_SECRET: bindings.secret(),
  GOOGLE_CLIENT_SECRET: bindings.secret(),
  CLOUDFLARE_DEPLOY_HOOK_URL: bindings.secret(),
  CLOUDFLARE_API_TOKEN: bindings.secret(),
};

/**
 * Solo el modo `deploy` (lo usan los comandos `prod:`) lee `.env.deploy` y
 * apunta a recursos reales. Cualquier otro modo usa los recursos simulados en local.
 */
export default defineConfig((ctx) => {
  if (ctx.mode !== 'deploy') {
    return {
      worker: {
        name: LOCAL_RESOURCES.workerName,
        compatibilityDate,
        compatibilityFlags,
        entrypoint,
        env: {
          DB: bindings.d1({ id: LOCAL_RESOURCES.d1DatabaseId, name: LOCAL_RESOURCES.d1DatabaseName }),
          MEDIA_BUCKET: bindings.r2({ name: LOCAL_RESOURCES.r2BucketName }),
          ...secrets,
          // En local todas las variables salen de `.dev.vars`.
          GOOGLE_CLIENT_ID: bindings.secret(),
          API_URL: bindings.secret(),
          ADMIN_ORIGIN: bindings.secret(),
          CLOUDFLARE_ACCOUNT_ID: bindings.secret(),
          PAGES_BUILD_LIMIT: bindings.secret(),
          ENVIRONMENT: bindings.secret(),
        },
      },
    };
  }

  const deploy = readDeployEnv();
  return {
    accountId: deploy.CLOUDFLARE_ACCOUNT_ID,
    worker: {
      name: deploy.API_WORKER_NAME,
      compatibilityDate,
      compatibilityFlags,
      entrypoint,
      domains: [deploy.API_DOMAIN],
      workersDev: false,
      env: {
        DB: bindings.d1({ id: deploy.D1_DATABASE_ID, name: deploy.D1_DATABASE_NAME }),
        MEDIA_BUCKET: bindings.r2({ name: deploy.R2_BUCKET_NAME }),
        ...secrets,
        GOOGLE_CLIENT_ID: bindings.text(deploy.GOOGLE_CLIENT_ID),
        API_URL: bindings.text(`https://${deploy.API_DOMAIN}`),
        ADMIN_ORIGIN: bindings.text(`https://${deploy.ADMIN_DOMAIN}`),
        CLOUDFLARE_ACCOUNT_ID: bindings.text(deploy.CLOUDFLARE_ACCOUNT_ID),
        PAGES_BUILD_LIMIT: bindings.text(String(deploy.PAGES_BUILD_LIMIT)),
        ENVIRONMENT: bindings.text('production'),
      },
    },
  };
});
