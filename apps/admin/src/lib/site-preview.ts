import { contrast, PAPER, readableColor } from '@repo/shared/colors';
import type { Locale } from '@repo/shared/locales';

type SectionNames = { translations: Partial<Record<string, { name: string }>> };

/** Nombres de las secciones como los muestra el sitio en `locale` (el orden ya viene de la API). */
export function previewSections(sections: SectionNames[], locale: Locale, defaultLocale: Locale): string[] {
  return sections.flatMap((section) => {
    const name = section.translations[locale]?.name ?? section.translations[defaultLocale]?.name;
    return name ? [name] : [];
  });
}

/**
 * El sitio usa los colores de marca como texto (enlaces, antetítulos) sobre el papel.
 * Si un color no llega a 4.5:1, el sitio lo oscurece: se devuelve el contraste original
 * y el tono que se usará. `null` si el color ya se lee bien (o todavía no es válido).
 */
export function adjustedTextColor(color: string): { ratio: string; color: string } | null {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return null;
  const adjusted = readableColor(color, PAPER);
  if (adjusted.toUpperCase() === color.toUpperCase()) return null;
  return { ratio: contrast(color, PAPER).toFixed(1), color: adjusted };
}
