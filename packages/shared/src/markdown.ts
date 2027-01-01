import markdownIt, { type MarkdownIt } from 'markdown-it';
import { YOUTUBE_ID_PATTERN } from './schemas/media.ts';
import { mediaKeySchema } from './schemas/settings.ts';

export type RenderMarkdownOptions = {
  /** Base pública de los archivos, sin barra final: `https://media.example.com`. */
  mediaUrl: string;
  /** Texto del atributo `title` del iframe cuando el video no tiene título. */
  videoFallbackTitle?: string;
};

const MEDIA_PREFIX = 'media:';
const YOUTUBE_PREFIX = 'youtube:';

function isMediaKey(value: string): boolean {
  return mediaKeySchema.safeParse(value).success;
}

function createRenderer(options: RenderMarkdownOptions): MarkdownIt {
  // html: false → el HTML del autor se escapa. No hay otro iframe que el de YouTube.
  const md = markdownIt({ html: false, linkify: true, typographer: false });
  const base = options.mediaUrl.replace(/\/+$/, '');
  const escape = md.utils.escapeHtml;

  // Por defecto, markdown-it rechaza esquemas desconocidos. Se permiten `media:` y `youtube:`.
  const defaultValidate = md.validateLink.bind(md);
  md.validateLink = (url) =>
    url.startsWith(MEDIA_PREFIX) || url.startsWith(YOUTUBE_PREFIX) || defaultValidate(url);

  // Una imagen de la biblioteca sola en su párrafo y con título (`![alt](media:x "Pie")`)
  // se publica como <figure> con el título de leyenda, sin el <p> alrededor.
  md.core.ruler.push('figure', (state) => {
    const { tokens } = state;
    for (let i = 1; i < tokens.length - 1; i++) {
      const open = tokens[i - 1];
      const inline = tokens[i];
      const close = tokens[i + 1];
      if (open?.type !== 'paragraph_open' || inline?.type !== 'inline' || close?.type !== 'paragraph_close') continue;
      const children = (inline.children ?? []).filter((child) => !(child.type === 'text' && !child.content.trim()));
      const image = children[0];
      if (children.length !== 1 || image?.type !== 'image') continue;
      const src = String(image.attrGet('src') ?? '');
      if (!src.startsWith(MEDIA_PREFIX) || !image.attrGet('title')) continue;
      image.meta = { ...image.meta, figure: true };
      open.hidden = true;
      close.hidden = true;
    }
  });

  md.renderer.rules.image = (tokens, index) => {
    const token = tokens[index];
    if (!token) return '';
    const src = String(token.attrGet('src') ?? '');
    const alt = token.content;

    if (src.startsWith(YOUTUBE_PREFIX)) {
      const id = src.slice(YOUTUBE_PREFIX.length);
      if (!YOUTUBE_ID_PATTERN.test(id)) return '';
      const title = alt || options.videoFallbackTitle || 'YouTube';
      return (
        `<iframe class="video" src="https://www.youtube-nocookie.com/embed/${id}" ` +
        `title="${escape(title)}" loading="lazy" ` +
        'allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" ' +
        'referrerpolicy="strict-origin-when-cross-origin"></iframe>'
      );
    }
    if (src.startsWith(MEDIA_PREFIX)) {
      const key = src.slice(MEDIA_PREFIX.length);
      if (!isMediaKey(key)) return '';
      const img = `<img src="${escape(`${base}/${key}`)}" alt="${escape(alt)}" loading="lazy" decoding="async">`;
      const caption = String(token.attrGet('title') ?? '');
      if (token.meta?.figure && caption) return `<figure>${img}<figcaption>${escape(caption)}</figcaption></figure>\n`;
      return img;
    }
    // Las imágenes solo salen de la biblioteca de archivos.
    return escape(alt);
  };

  const defaultLinkOpen =
    md.renderer.rules.link_open ?? ((tokens, index, opts, _env, self) => self.renderToken(tokens, index, opts));
  md.renderer.rules.link_open = (tokens, index, opts, env, self) => {
    const token = tokens[index];
    const href = String(token?.attrGet('href') ?? '');
    if (token && href.startsWith(MEDIA_PREFIX)) {
      const key = href.slice(MEDIA_PREFIX.length);
      token.attrSet('href', isMediaKey(key) ? `${base}/${key}` : '#');
    } else if (token && href.startsWith(YOUTUBE_PREFIX)) {
      token.attrSet('href', '#');
    }
    return defaultLinkOpen(tokens, index, opts, env, self);
  };

  return md;
}

/**
 * Convierte el Markdown de un post en HTML seguro:
 * - `![texto](media:<clave>)`: imagen de la biblioteca; con título (`"Pie"`) y sola en su
 *   párrafo, <figure> con el título como leyenda.
 * - `[Informe (PDF, 2.4 MB)](media:<clave>)`: enlace a un documento.
 * - `![título](youtube:<id>)`: iframe de youtube-nocookie.com.
 */
export function renderMarkdown(content: string, options: RenderMarkdownOptions): string {
  return createRenderer(options).render(content);
}

/** Claves de `media` usadas en un contenido Markdown. */
export function extractMediaKeys(content: string): string[] {
  const keys = new Set<string>();
  for (const match of content.matchAll(/\]\(media:([^)\s]+)\)/g)) {
    const key = match[1];
    if (key && isMediaKey(key)) keys.add(key);
  }
  return [...keys];
}
