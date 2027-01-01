import { renderMarkdown } from '@repo/shared/markdown';
import markdownIt from 'markdown-it';
import {
  defaultMarkdownParser,
  defaultMarkdownSerializer,
  MarkdownParser,
  MarkdownSerializer,
  schema as commonmarkSchema,
} from 'prosemirror-markdown';
import { type Node, Schema } from 'prosemirror-model';

/**
 * Esquema del editor visual: lo mismo que CommonMark (párrafos, títulos, listas,
 * citas, código, enlaces, negrita y cursiva) y nada más, porque es lo que
 * `renderMarkdown` publica. Las imágenes guardan su `src` tal cual
 * (`media:<clave>`, `youtube:<id>`); cómo se ven lo decide la vista del editor.
 */
type NodeName =
  | 'doc'
  | 'paragraph'
  | 'blockquote'
  | 'horizontal_rule'
  | 'heading'
  | 'code_block'
  | 'ordered_list'
  | 'bullet_list'
  | 'list_item'
  | 'text'
  | 'image'
  | 'hard_break';
type MarkName = 'em' | 'strong' | 'link' | 'code';

export const schema = new Schema<NodeName, MarkName>({
  nodes: commonmarkSchema.spec.nodes
    .update('image', {
      inline: true,
      group: 'inline',
      draggable: true,
      attrs: { src: { validate: 'string' }, alt: { default: null }, title: { default: null } },
      // Solo se pegan imágenes copiadas del propio editor: las de otras webs no
      // saldrían en el sitio, que solo muestra archivos de la biblioteca.
      parseDOM: [
        {
          tag: 'img[data-src]',
          getAttrs: (dom) => ({
            src: dom.getAttribute('data-src'),
            alt: dom.getAttribute('alt'),
            title: dom.getAttribute('title'),
          }),
        },
      ],
      toDOM: (node) => ['img', { 'data-src': node.attrs.src, alt: node.attrs.alt, title: node.attrs.title }],
    })
    // Las listas nuevas son compactas (sin línea en blanco entre elementos).
    .update('bullet_list', {
      content: 'list_item+',
      group: 'block',
      attrs: { tight: { default: true } },
      parseDOM: [{ tag: 'ul', getAttrs: (dom) => ({ tight: dom.getAttribute('data-tight') !== 'false' }) }],
      toDOM: (node) => ['ul', { 'data-tight': String(node.attrs.tight) }, 0],
    })
    .update('ordered_list', {
      content: 'list_item+',
      group: 'block',
      attrs: { order: { default: 1 }, tight: { default: true } },
      parseDOM: [
        {
          tag: 'ol',
          getAttrs: (dom) => ({
            order: Number(dom.getAttribute('start') ?? 1) || 1,
            tight: dom.getAttribute('data-tight') !== 'false',
          }),
        },
      ],
      toDOM: (node) => [
        'ol',
        { start: node.attrs.order === 1 ? null : node.attrs.order, 'data-tight': String(node.attrs.tight) },
        0,
      ],
    }),
  marks: commonmarkSchema.spec.marks.update('link', {
    attrs: { href: { validate: 'string' }, title: { default: null } },
    inclusive: false,
    // Al pegar desde otra web se descartan los enlaces `javascript:` y similares.
    parseDOM: [
      {
        tag: 'a[href], a[data-href]',
        getAttrs: (dom) => {
          const href = dom.getAttribute('data-href') ?? dom.getAttribute('href') ?? '';
          return isSafeHref(href) ? { href, title: dom.getAttribute('title') } : false;
        },
      },
    ],
    // Los documentos (`media:`) no tienen dirección navegable dentro del panel.
    toDOM: (mark) => {
      const href = String(mark.attrs.href);
      const media = href.startsWith(MEDIA_PREFIX);
      return [
        'a',
        {
          href: media ? null : href,
          'data-href': href,
          title: mark.attrs.title,
          class: media ? 'document' : null,
          rel: 'noopener noreferrer',
        },
        0,
      ];
    },
  }),
});

export const MEDIA_PREFIX = 'media:';
export const YOUTUBE_PREFIX = 'youtube:';

/** Igual que markdown-it: se rechazan `javascript:`, `vbscript:`, `file:` y `data:`. */
export function isSafeHref(href: string): boolean {
  return !/^\s*(javascript|vbscript|file|data):/i.test(href);
}

/**
 * Misma configuración de markdown-it que `renderMarkdown`, para que el editor
 * entienda el texto exactamente como lo publicará el sitio.
 */
function createTokenizer() {
  const md = markdownIt({ html: false, linkify: true, typographer: false });
  const defaultValidate = md.validateLink.bind(md);
  md.validateLink = (url) => url.startsWith(MEDIA_PREFIX) || url.startsWith(YOUTUBE_PREFIX) || defaultValidate(url);
  return md;
}

const parser = new MarkdownParser(schema, createTokenizer(), {
  ...defaultMarkdownParser.tokens,
  image: {
    node: 'image',
    getAttrs: (token) => ({
      src: token.attrGet('src') ?? '',
      alt: token.children?.[0]?.content ?? null,
      title: token.attrGet('title') || null,
    }),
  },
  // Sin `ignore`, un token desconocido (tabla, tachado…) hace fallar el análisis y
  // el contenido se queda en la vista Markdown en vez de perder partes.
});

const serializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list(state, node) {
      state.renderList(node, '  ', () => '- ');
    },
    image(state, node) {
      const alt = String(node.attrs.alt ?? '');
      const src = String(node.attrs.src).replace(/[()]/g, '\\$&');
      const title = node.attrs.title ? ` "${String(node.attrs.title).replace(/"/g, '\\"')}"` : '';
      state.write(`![${state.esc(alt)}](${src}${title})`);
    },
  },
  defaultMarkdownSerializer.marks,
  // Un `&copy;` o un `<https://…>` escritos como texto no deben convertirse en
  // entidad ni en enlace al publicar.
  { escapeExtraCharacters: /&(?=#?\w+;)|<(?=[^\s<>]+[:@][^\s<>]*>)/g },
);

/** Markdown → documento del editor. Lanza un error si usa algo que el esquema no tiene. */
export function parseMarkdown(markdown: string): Node {
  return parser.parse(markdown);
}

/** Documento del editor → Markdown, sin saltos de línea al final. */
export function serializeMarkdown(doc: Node): string {
  return serializer.serialize(doc).replace(/\s+$/, '');
}

// La base da igual: solo se comparan dos HTML generados con la misma.
const COMPARE_OPTIONS = { mediaUrl: 'https://media.example.com' };

function normalizedHtml(markdown: string): string {
  return renderMarkdown(markdown, COMPARE_OPTIONS).replace(/\s+/g, ' ').replace(/> </g, '><').trim();
}

/**
 * ¿Se puede editar este Markdown en la vista visual sin cambiar lo que publica el
 * sitio? Se convierte al editor y de vuelta, y se compara el HTML de ambos textos.
 * Si difiere (tablas, tachado, HTML escrito a mano…), hay que usar la vista Markdown.
 */
export function canEditVisually(markdown: string): boolean {
  let doc: Node;
  try {
    doc = parseMarkdown(markdown);
  } catch {
    return false;
  }
  return normalizedHtml(serializeMarkdown(doc)) === normalizedHtml(markdown);
}
