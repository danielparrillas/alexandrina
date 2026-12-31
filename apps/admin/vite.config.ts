import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// SPA estática. Pages sirve `index.html` en las rutas desconocidas solo si no
// existe un `404.html` en la raíz, así que el fallback es `index.html`.
export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ fallback: 'index.html' }),
    }),
  ],
  server: { port: 5173, strictPort: true },
});
