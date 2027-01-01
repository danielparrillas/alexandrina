import { defineConfig } from 'vitest/config';

// Pruebas en Node: la lógica pura del sitio y una compilación completa contra una API simulada.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    expect: { requireAssertions: true },
  },
});
