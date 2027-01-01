import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/**
 * Dos proyectos:
 * - `server`: lógica sin interfaz (`*.test.ts`), en Node.
 * - `client`: componentes (`*.svelte.test.ts`) en Chromium real, con el mismo Vite que el panel.
 *   Necesita el navegador de Playwright una vez: `pnpm --filter @repo/admin exec playwright install chromium`.
 */
export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    projects: [
      {
        test: {
          name: 'server',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.svelte.test.ts'],
        },
      },
      {
        extends: './vite.config.ts',
        test: {
          name: 'client',
          include: ['src/**/*.svelte.test.ts'],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
