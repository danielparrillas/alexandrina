import type { APIRoute } from 'astro';
import { brandMarkSvg } from '@repo/shared/brand-mark';
import { loadSite } from '../lib/site.ts';

/** Favicon por defecto, el mismo del panel: se usa si el sitio no tiene uno propio. */
export const GET = (async () => {
  const site = await loadSite();
  return new Response(brandMarkSvg(site.settings.colorPrimary), { headers: { 'Content-Type': 'image/svg+xml' } });
}) satisfies APIRoute;
