import type { Locale } from '@repo/shared/locales';
import type { SiteSettings } from '@repo/shared/schemas';
import type { InferResponseType } from 'hono/client';
import { api, unwrap } from './api.ts';
import { i18n } from './i18n.svelte.ts';

export type SiteStatus = InferResponseType<typeof api.admin.site.status.$get, 200>;
export type BuildsSummary = InferResponseType<typeof api.admin.site.builds.$get, 200>;

let settings = $state<SiteSettings | null>(null);
let status = $state<SiteStatus | null>(null);

/** Texto en el idioma del panel si el sitio lo tiene; si no, en su idioma principal. */
export function localized(value: Partial<Record<Locale, string>> | undefined, fallback: Locale): string {
  return value?.[i18n.locale] ?? value?.[fallback] ?? '';
}

/**
 * Configuración pública del sitio (nombre y logo del panel) y estado de
 * publicación, compartidos por el encabezado y las páginas.
 */
export const site = {
  get settings() {
    return settings;
  },
  get status() {
    return status;
  },
  get name(): string {
    return settings ? localized(settings.shortName, settings.defaultLocale) : '';
  },

  async loadSettings(): Promise<SiteSettings | null> {
    try {
      // Ruta pública: su CORS admite el origen del panel, pero sin credenciales.
      settings = (await unwrap(api.public.settings.$get(undefined, { init: { credentials: 'omit' } }))) as SiteSettings;
    } catch {
      settings = null;
    }
    return settings;
  },

  setSettings(value: SiteSettings): void {
    settings = value;
  },

  /** Se llama después de cada cambio que puede afectar al sitio. */
  async refreshStatus(): Promise<void> {
    try {
      status = await unwrap(api.admin.site.status.$get());
    } catch {
      // El encabezado conserva el último estado conocido.
    }
  },

  clear(): void {
    status = null;
  },
};
