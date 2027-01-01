import { type Locale, localeSchema } from '@repo/shared/locales';
import { slugSchema, YOUTUBE_ID_PATTERN } from '@repo/shared/schemas';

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

/**
 * Dirección escrita en el diálogo de enlace → `href`, o `null` si no sirve.
 * Acepta http(s), correo, teléfono y rutas del propio sitio (`/…`, `#…`); a un
 * dominio suelto (`example.com/x`) le antepone `https://` y a un correo, `mailto:`.
 */
export function linkHref(input: string): string | null {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  if (/^(\/|#)/.test(value)) return value;
  if (/^(mailto|tel):.+/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) {
    try {
      return new URL(value).hostname ? value : null;
    } catch {
      return null;
    }
  }
  if (/^[^@/:]+@[^@/:]+\.[a-z]{2,}$/i.test(value)) return `mailto:${value}`;
  // Sin esquema: tiene que parecer un dominio (algo.tld), no `javascript:…` ni texto suelto.
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(value)) return `https://${value}`;
  return null;
}

/** Campos de una traducción tal como los edita el panel. */
export type DraftFields = { title: string; slug: string; excerpt: string; content: string; coverAlt: string };

/**
 * Un campo con error. `locale` es `null` en los campos comunes (sección, autor,
 * portada). `reason` elige el texto: falta, dirección mal escrita o lo rechazó la API.
 */
export type FieldIssue = { locale: Locale | null; field: string; reason: 'required' | 'slug' | 'invalid' };

function hasText(draft: DraftFields): boolean {
  return [draft.title, draft.excerpt, draft.content, draft.coverAlt].some((value) => value.trim() !== '');
}

/**
 * Errores que se ven antes de guardar. Un idioma sin título no se guarda: si ya
 * tiene texto, se avisa en vez de descartarlo en silencio. Un post nuevo necesita
 * al menos un idioma con título; el aviso va en el primero de `locales`.
 */
export function draftIssues(
  drafts: Partial<Record<Locale, DraftFields>>,
  locales: readonly Locale[],
  isNew: boolean,
): FieldIssue[] {
  const issues: FieldIssue[] = [];
  let titled = false;
  for (const locale of locales) {
    const draft = drafts[locale];
    if (!draft) continue;
    if (!draft.title.trim()) {
      if (hasText(draft)) issues.push({ locale, field: 'title', reason: 'required' });
      continue;
    }
    titled = true;
    if (!draft.slug.trim()) issues.push({ locale, field: 'slug', reason: 'required' });
    else if (!slugSchema.safeParse(draft.slug).success) issues.push({ locale, field: 'slug', reason: 'slug' });
  }
  const first = locales[0];
  if (isNew && !titled && issues.length === 0 && first) issues.push({ locale: first, field: 'title', reason: 'required' });
  return issues;
}

/**
 * Rutas de error de la API → campos. `translations.es.slug` es el slug en español;
 * una ruta sin idioma es un campo común. `locale` indica a qué idioma pertenece la
 * petición de una sola traducción.
 */
export function apiIssues(paths: Iterable<string>, locale: Locale | null = null): FieldIssue[] {
  const issues: FieldIssue[] = [];
  for (const path of paths) {
    const match = path.match(/^translations\.([^.]+)\.(\w+)/);
    const pathLocale = localeSchema.safeParse(match?.[1]);
    if (pathLocale.success && match?.[2]) issues.push({ locale: pathLocale.data, field: match[2], reason: 'invalid' });
    else if (locale && /^(slug|title|excerpt|content|coverAlt|status)\b/.test(path)) {
      issues.push({ locale, field: path.split('.')[0] ?? path, reason: 'invalid' });
    } else issues.push({ locale: null, field: path.split('.')[0] ?? path, reason: 'invalid' });
  }
  return issues;
}

export type ChangedTranslation = { postId: string; locale: string; title: string; status: 'DRAFT' | 'PUBLISHED' };
export type ChangedPost = { postId: string; title: string; translations: { locale: string; status: 'DRAFT' | 'PUBLISHED' }[] };

/**
 * Agrupa por post las traducciones modificadas desde la última publicación,
 * conservando el orden de llegada (la más reciente primero). El título es el
 * de la traducción en el idioma del panel si cambió; si no, el de la primera.
 */
export function groupChangedPosts(changes: readonly ChangedTranslation[], preferred: Locale): ChangedPost[] {
  const groups = new Map<string, ChangedPost>();
  for (const change of changes) {
    let group = groups.get(change.postId);
    if (!group) {
      group = { postId: change.postId, title: change.title, translations: [] };
      groups.set(change.postId, group);
    }
    if (change.locale === preferred) group.title = change.title;
    group.translations.push({ locale: change.locale, status: change.status });
  }
  return [...groups.values()];
}
