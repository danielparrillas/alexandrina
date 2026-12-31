import { isLocale, LOCALE_CODES, LOCALES, type Locale } from '@repo/shared/locales';
import { messages } from './messages/index.ts';

const STORAGE_KEY = 'panel-locale';

/** Idioma guardado; si no hay, el del navegador si está disponible; si no, el primero. */
function initialLocale(): Locale {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && isLocale(stored)) return stored;
  for (const language of navigator.languages) {
    const base = language.toLowerCase().split('-')[0] ?? '';
    if (isLocale(base)) return base;
  }
  return LOCALE_CODES[0] ?? 'es';
}

let current = $state<Locale>(initialLocale());

/**
 * Idioma del panel. Lo elige cada persona y es independiente de los idiomas del
 * sitio. `i18n.t` es reactivo: al cambiar de idioma se actualiza todo el panel.
 */
export const i18n = {
  get locale() {
    return current;
  },
  set locale(locale: Locale) {
    current = locale;
    localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  },
  get t() {
    return messages[current];
  },
  /** Formato regional del idioma del panel, para fechas y números con `Intl`. */
  get intl() {
    return LOCALES[current].regionalFormat;
  },
};

document.documentElement.lang = current;

export function localeName(locale: Locale): string {
  return LOCALES[locale].name;
}

export function formatDate(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return '';
  return new Intl.DateTimeFormat(i18n.intl, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export function formatBytes(bytes: number): string {
  const units = ['byte', 'kilobyte', 'megabyte'] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return new Intl.NumberFormat(i18n.intl, {
    style: 'unit',
    unit: units[unit],
    unitDisplay: 'short',
    maximumFractionDigits: unit === 0 ? 0 : 1,
  }).format(value);
}

export function monthName(date: Date): string {
  return new Intl.DateTimeFormat(i18n.intl, { month: 'long', timeZone: 'UTC' }).format(date);
}
