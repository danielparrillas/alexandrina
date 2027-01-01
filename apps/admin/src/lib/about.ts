import type { Locale } from '@repo/shared/locales';

/** Texto de «Acerca de» por idioma, tal como se edita en el panel. */
export type AboutTexts = Partial<Record<Locale, string>>;

/** Quita los idiomas sin texto: así no se guarda una página vacía. */
export function cleanAbout(texts: AboutTexts): AboutTexts {
  return Object.fromEntries(Object.entries(texts).filter(([, value]) => value?.trim())) as AboutTexts;
}

/** Si lo editado difiere de lo guardado; dejar en blanco un idioma sin texto no cuenta como cambio. */
export function aboutChanged(texts: AboutTexts, saved: AboutTexts): boolean {
  const next = cleanAbout(texts);
  const before = cleanAbout(saved);
  const keys = new Set([...Object.keys(next), ...Object.keys(before)]) as Set<Locale>;
  return [...keys].some((key) => next[key] !== before[key]);
}
