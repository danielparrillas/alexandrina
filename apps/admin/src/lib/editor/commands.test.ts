import { type Command, EditorState, NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { blockKind, insertMarkdownBlock, linkAt, removeLink, setImageAlt, setLink, toggleList } from './commands.ts';
import { parseMarkdown, schema, serializeMarkdown } from './markdown.ts';

/** Estado con el cursor en `at` (posición del documento). */
function stateOf(markdown: string, at?: number): EditorState {
  const doc = parseMarkdown(markdown);
  const state = EditorState.create({ doc });
  const pos = at ?? doc.content.size - 1;
  return state.apply(state.tr.setSelection(TextSelection.create(doc, pos)));
}

function apply(state: EditorState, command: Command): EditorState {
  let next = state;
  const done = command(state, (tr) => (next = state.apply(tr)));
  expect(done).toBe(true);
  return next;
}

const IMAGE = '![Foto](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)';

describe('insertMarkdownBlock', () => {
  it('pone la imagen en su propio párrafo después del texto, con el cursor a continuación', () => {
    const next = apply(stateOf('Hola mundo', 3), insertMarkdownBlock(IMAGE));
    expect(serializeMarkdown(next.doc)).toBe(`Hola mundo\n\n${IMAGE}`);
    expect(next.selection.$from.parent.type).toBe(schema.nodes.paragraph);
    expect(next.selection.$from.parent.content.size).toBe(0);
  });

  it('reemplaza el párrafo vacío donde está el cursor', () => {
    const next = apply(stateOf(''), insertMarkdownBlock(IMAGE));
    expect(serializeMarkdown(next.doc)).toBe(IMAGE);
    expect(next.doc.childCount).toBe(2);
  });

  it('no agrega un párrafo vacío si ya hay texto después', () => {
    const next = apply(stateOf('Uno\n\nDos', 2), insertMarkdownBlock(IMAGE));
    expect(serializeMarkdown(next.doc)).toBe(`Uno\n\n${IMAGE}\n\nDos`);
    expect(next.doc.childCount).toBe(3);
  });
});

describe('toggleList', () => {
  it('crea la lista, cambia su tipo y la quita', () => {
    const bullet = apply(stateOf('Uno'), toggleList(schema.nodes.bullet_list));
    expect(serializeMarkdown(bullet.doc)).toBe('- Uno');
    const ordered = apply(bullet, toggleList(schema.nodes.ordered_list));
    expect(serializeMarkdown(ordered.doc)).toBe('1. Uno');
    const plain = apply(ordered, toggleList(schema.nodes.ordered_list));
    expect(serializeMarkdown(plain.doc)).toBe('Uno');
    expect(blockKind(plain)).toBe('paragraph');
  });
});

describe('enlaces', () => {
  it('encuentra el enlace completo bajo el cursor y lo cambia o lo quita', () => {
    const state = stateOf('Ver [el sitio](https://example.com) hoy', 7);
    expect(linkAt(state)).toEqual({ href: 'https://example.com', from: 5, to: 13 });
    const changed = apply(state, setLink('https://example.com/otra'));
    expect(serializeMarkdown(changed.doc)).toBe('Ver [el sitio](https://example.com/otra) hoy');
    const removed = apply(changed, removeLink());
    expect(serializeMarkdown(removed.doc)).toBe('Ver el sitio hoy');
  });

  it('sin selección inserta el texto ya enlazado', () => {
    const next = apply(stateOf('Hola y más', 6), setLink('https://example.com', 'Mi sitio'));
    expect(serializeMarkdown(next.doc)).toBe('Hola [Mi sitio](https://example.com)y más');
  });

  it('fuera de un enlace no hay nada que quitar', () => {
    expect(removeLink()(stateOf('Hola'))).toBe(false);
  });
});

describe('setImageAlt', () => {
  it('cambia el texto alternativo de la imagen seleccionada', () => {
    const base = stateOf(IMAGE);
    const selected = base.apply(base.tr.setSelection(NodeSelection.create(base.doc, 1)));
    const next = apply(selected, setImageAlt('Equipo completo'));
    expect(serializeMarkdown(next.doc)).toBe('![Equipo completo](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)');
  });
});
