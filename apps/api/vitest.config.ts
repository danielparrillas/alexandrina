import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Las pruebas corren en el runtime de Workers con D1 y R2 simulados. Google y la
// API de Cloudflare se simulan interceptando `fetch`.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      config: true,
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('../../packages/shared/migrations'),
          ADMIN_AUTH_SECRET: 'test-secret-test-secret-test-secret-0000',
          GOOGLE_CLIENT_ID: 'test-client-id',
          GOOGLE_CLIENT_SECRET: 'test-client-secret',
          API_URL: 'http://localhost:8787',
          ADMIN_ORIGIN: 'http://localhost:5173',
          CLOUDFLARE_DEPLOY_HOOK_URL: 'https://hooks.test.invalid/deploy',
          CLOUDFLARE_API_TOKEN: 'test-token',
          CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
          PAGES_BUILD_LIMIT: '500',
          ENVIRONMENT: 'development',
        },
      },
    })),
  ],
  test: {
    setupFiles: ['./test/setup.ts'],
  },
});
