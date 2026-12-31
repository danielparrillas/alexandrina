import type { Locale } from '@repo/shared/locales';
import { YOUTUBE_ID_PATTERN } from '@repo/shared/schemas';

/** Título en el idioma del panel; si no existe, el de cualquier traducción. */
export function postTitle(translations: Partial<Record<string, { title: string }>>, preferred: Locale): string {
  return translations[preferred]?.title ?? Object.values(translations).find((t) => t?.title)?.title ?? '';
}

/** Dirección a partir del título: minúsculas, sin acentos y con guiones. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** Extrae el ID de un enlace de YouTube (watch, youtu.be, shorts o embed), o el ID solo. */
export function youtubeId(input: string): string | null {
  const value = input.trim();
  if (YOUTUBE_ID_PATTERN.test(value)) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
  }
  return id && YOUTUBE_ID_PATTERN.test(id) ? id : null;
}

/** Formato corto para el enlace de un documento: "PDF, 2.4 MB". */
export function documentLabel(name: string, size: string): string {
  const ext = name.split('.').pop()?.toUpperCase() ?? '';
  return `${ext}, ${size}`;
}
