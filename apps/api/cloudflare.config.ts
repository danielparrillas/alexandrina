import { bindings, defineConfig } from 'cf/config';
import { LOCAL_RESOURCES, readDeployEnv } from '../../scripts/lib/deploy-env.ts';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

/**
 * Solo el modo `deploy` (lo usan los comandos `prod:`) lee `.env.deploy` y
 * apunta a recursos reales. Cualquier otro modo usa los recursos simulados en local.
 */
export default defineConfig((ctx) => {
  if (ctx.mode !== 'deploy') {
    return {
      worker: {
        name: LOCAL_RESOURCES.workerName,
        compatibilityDate: '2026-12-01',
        compatibilityFlags: ['nodejs_compat'],
        entrypoint,
        env: {
          DB: bindings.d1({ id: LOCAL_RESOURCES.d1DatabaseId, name: LOCAL_RESOURCES.d1DatabaseName }),
          MEDIA_BUCKET: bindings.r2({ name: LOCAL_RESOURCES.r2BucketName }),
        },
      },
    };
  }

  const deploy = readDeployEnv();
  return {
    accountId: deploy.CLOUDFLARE_ACCOUNT_ID,
    worker: {
      name: deploy.API_WORKER_NAME,
      compatibilityDate: '2026-12-01',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint,
      domains: [deploy.API_DOMAIN],
      workersDev: false,
      env: {
        DB: bindings.d1({ id: deploy.D1_DATABASE_ID, name: deploy.D1_DATABASE_NAME }),
        MEDIA_BUCKET: bindings.r2({ name: deploy.R2_BUCKET_NAME }),
      },
    },
  };
});
