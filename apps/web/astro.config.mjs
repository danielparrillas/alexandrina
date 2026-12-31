import { defineConfig } from 'astro/config';

// Sitio 100 % estático, sin adaptador. Los idiomas activos vienen de la API al
// compilar, así que no se usa la opción `i18n` de Astro.
export default defineConfig({
  output: 'static',
  server: { port: 4321 },
});
