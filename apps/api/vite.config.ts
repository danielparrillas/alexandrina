import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [cloudflare()],
  // La API no sirve archivos estáticos; así Vite no confunde /public/* con su carpeta public.
  publicDir: false,
  // El CORS lo decide la API (solo ADMIN_ORIGIN, con credenciales); el de Vite respondería
  // los preflight por su cuenta, sin credenciales.
  server: { port: 8787, strictPort: true, cors: false },
});
