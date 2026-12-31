import { defineConfig, envField } from 'astro/config';

// Sitio 100 % estático, sin adaptador. Los idiomas activos vienen de la API al
// compilar, así que no se usa la opción `i18n` de Astro.
export default defineConfig({
  output: 'static',
  // `file` genera `404.html` y `en/404.html` (Pages usa el 404.html más cercano)
  // y `/noticias/mi-post.html`, que Pages sirve como `/noticias/mi-post`.
  build: { format: 'file' },
  trailingSlash: 'never',
  server: { port: 4321 },
  env: {
    schema: {
      // Solo se leen al compilar; ninguna llega al navegador.
      API_URL: envField.string({ context: 'server', access: 'public', url: true }),
      SITE_URL: envField.string({ context: 'server', access: 'public', url: true }),
      MEDIA_URL: envField.string({ context: 'server', access: 'public', url: true }),
    },
  },
});
