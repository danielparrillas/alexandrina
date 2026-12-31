import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

const url = z.url().transform((value) => value.replace(/\/$/, ''));

/**
 * Variables del panel. Son públicas y se incrustan al compilar (`static`): el
 * panel es una SPA sin servidor y Pages las define en la compilación.
 */
export const variables = defineEnvVars({
  PUBLIC_API_URL: { public: true, static: true, schema: url, description: 'URL de la API en el navegador' },
  PUBLIC_MEDIA_URL: { public: true, static: true, schema: url, description: 'Base de los archivos' },
});
