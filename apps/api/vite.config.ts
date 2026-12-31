import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [cloudflare()],
  // La API no sirve archivos estáticos; así Vite no confunde /public/* con su carpeta public.
  publicDir: false,
  server: { port: 8787, strictPort: true },
});
