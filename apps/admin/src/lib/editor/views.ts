import { mediaKeySchema, YOUTUBE_ID_PATTERN } from '@repo/shared/schemas';
import type { Node } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet, type NodeView } from 'prosemirror-view';
import { MEDIA_PREFIX, YOUTUBE_PREFIX } from './markdown.ts';

export type ImageViewTexts = {
  /** Se muestra cuando el video no tiene título. */
  videoFallback: string;
  /** Imagen que no es de la biblioteca: el sitio solo publica su texto. */
  externalImage: string;
  /** Archivo que ya no existe o clave mal escrita. */
  missingFile: string;
};

/** Qué es una imagen según su `src`, igual que lo interpreta `renderMarkdown`. */
export type ImageKind = { kind: 'media'; key: string } | { kind: 'video'; id: string } | { kind: 'external' };

export function imageKind(src: string): ImageKind {
  if (src.startsWith(MEDIA_PREFIX)) {
    const key = src.slice(MEDIA_PREFIX.length);
    return mediaKeySchema.safeParse(key).success ? { kind: 'media', key } : { kind: 'external' };
  }
  if (src.startsWith(YOUTUBE_PREFIX)) {
    const id = src.slice(YOUTUBE_PREFIX.length);
    return YOUTUBE_ID_PATTERN.test(id) ? { kind: 'video', id } : { kind: 'external' };
  }
  return { kind: 'external' };
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * Cómo se ve cada imagen dentro del editor: la imagen de la biblioteca, una
 * tarjeta con la miniatura del video, o un aviso si el sitio no la mostraría.
 */
export function imageView(mediaUrl: string, texts: ImageViewTexts) {
  return (initial: Node): NodeView => {
    const dom = element('span', 'pm-image');
    let current = initial;

    function render(node: Node) {
      dom.replaceChildren();
      const alt = String(node.attrs.alt ?? '');
      const kind = imageKind(String(node.attrs.src));
      dom.dataset.kind = kind.kind;
      if (kind.kind === 'media') {
        const img = element('img', '');
        img.src = `${mediaUrl}/${kind.key}`;
        img.alt = alt;
        img.draggable = false;
        img.onerror = () => {
          dom.dataset.kind = 'missing';
          dom.replaceChildren(element('span', 'pm-image-note', `${texts.missingFile}: ${alt || kind.key}`));
        };
        dom.append(img);
        const caption = String(node.attrs.title ?? '');
        if (caption) dom.append(element('span', 'pm-caption', caption));
      } else if (kind.kind === 'video') {
        const thumb = element('img', 'pm-video-thumb');
        // Miniatura pública de YouTube; el sitio muestra el reproductor de youtube-nocookie.
        thumb.src = `https://i.ytimg.com/vi/${kind.id}/hqdefault.jpg`;
        thumb.alt = '';
        thumb.draggable = false;
        const play = element('span', 'pm-video-play');
        play.setAttribute('aria-hidden', 'true');
        dom.append(thumb, play, element('span', 'pm-video-title', alt || texts.videoFallback));
      } else {
        dom.append(element('span', 'pm-image-note', `${texts.externalImage}: ${alt}`));
      }
    }

    render(initial);
    return {
      dom,
      update(node) {
        if (node.type !== current.type) return false;
        const changed = (['src', 'alt', 'title'] as const).some((name) => node.attrs[name] !== current.attrs[name]);
        if (changed) render(node);
        current = node;
        return true;
      },
      ignoreMutation: () => true,
    };
  };
}

/** Texto de ayuda mientras el documento está vacío. */
export function placeholder(text: string): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        const { doc } = state;
        const first = doc.firstChild;
        if (doc.childCount !== 1 || !first?.isTextblock || first.content.size > 0) return null;
        return DecorationSet.create(doc, [
          Decoration.node(0, first.nodeSize, { class: 'pm-placeholder', 'data-placeholder': text }),
        ]);
      },
    },
  });
}
