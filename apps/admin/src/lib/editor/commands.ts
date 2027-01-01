import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from 'prosemirror-commands';
import { redo, undo } from 'prosemirror-history';
import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { MarkType, Node, NodeType } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { type Command, type EditorState, NodeSelection, type Plugin, TextSelection } from 'prosemirror-state';
import { addRowAfter, cellAround, goToNextCell, isInTable, nextCell, selectedRect, tableEditing } from 'prosemirror-tables';
import { type CellAlign, parseMarkdown, schema } from './markdown.ts';

const { nodes, marks } = schema;

/** Tipo del bloque donde está el cursor, como lo muestra la barra. */
export type BlockKind = 'paragraph' | 'heading2' | 'heading3' | 'heading4' | 'code' | 'other';

export const HEADING_LEVELS = [2, 3, 4] as const;

export function isMarkActive(state: EditorState, type: MarkType): boolean {
  const { from, $from, to, empty } = state.selection;
  if (empty) return Boolean(type.isInSet(state.storedMarks ?? $from.marks()));
  return state.doc.rangeHasMark(from, to, type);
}

export function blockKind(state: EditorState): BlockKind {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) && $from.parent.type !== $to.parent.type) return 'other';
  const parent = $from.parent;
  if (parent.type === nodes.paragraph) return 'paragraph';
  if (parent.type === nodes.code_block) return 'code';
  if (parent.type === nodes.heading) {
    const level = Number(parent.attrs.level);
    if (level === 2 || level === 3 || level === 4) return `heading${level}`;
  }
  return 'other';
}

export function setBlock(kind: Exclude<BlockKind, 'other'>): Command {
  if (kind === 'paragraph') return setBlockType(nodes.paragraph);
  if (kind === 'code') return setBlockType(nodes.code_block);
  return setBlockType(nodes.heading, { level: Number(kind.slice(-1)) });
}

/** ¿El cursor está dentro de un nodo de este tipo (lista, cita)? */
export function isInside(state: EditorState, type: NodeType): boolean {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === type) return true;
  return false;
}

/** Con el cursor en una lista de este tipo la quita; si no, la crea (o cambia el tipo). */
export function toggleList(type: NodeType): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (node.type !== nodes.bullet_list && node.type !== nodes.ordered_list) continue;
      if (node.type === type) return liftListItem(nodes.list_item)(state, dispatch);
      if (dispatch) dispatch(state.tr.setNodeMarkup($from.before(depth), type, { ...node.attrs, order: 1 }));
      return true;
    }
    return wrapInList(type)(state, dispatch);
  };
}

export function toggleBlockquote(): Command {
  return (state, dispatch) => (isInside(state, nodes.blockquote) ? lift(state, dispatch) : wrapIn(nodes.blockquote)(state, dispatch));
}

export type LinkRange = { href: string; from: number; to: number };

/** El enlace bajo el cursor (o que cubre la selección), con su extensión completa. */
export function linkAt(state: EditorState): LinkRange | null {
  const { $from, from, to } = state.selection;
  const mark = marks.link.isInSet($from.marks()) ?? marks.link.isInSet($from.nodeAfter?.marks ?? []);
  if (!mark) return null;
  const parent = $from.parent;
  const start = $from.start();
  // Recorre los hijos del bloque para encontrar el tramo continuo con ese enlace.
  let rangeFrom = -1;
  let rangeTo = -1;
  let found: LinkRange | null = null;
  parent.forEach((child, offset) => {
    if (found) return;
    const childFrom = start + offset;
    const childTo = childFrom + child.nodeSize;
    if (mark.isInSet(child.marks)) {
      if (rangeFrom < 0) rangeFrom = childFrom;
      rangeTo = childTo;
    } else if (rangeFrom >= 0) {
      if (rangeFrom <= from && rangeTo >= to) found = { href: String(mark.attrs.href), from: rangeFrom, to: rangeTo };
      rangeFrom = -1;
    }
  });
  if (!found && rangeFrom >= 0 && rangeFrom <= from && rangeTo >= to) {
    found = { href: String(mark.attrs.href), from: rangeFrom, to: rangeTo };
  }
  return found;
}

/**
 * Pone un enlace: reemplaza el que hay bajo el cursor, enlaza la selección o, sin
 * selección, inserta `text` enlazado (la propia dirección si no hay texto).
 */
export function setLink(href: string, text = ''): Command {
  return (state, dispatch) => {
    if (!dispatch) return true;
    const mark = marks.link.create({ href });
    const existing = linkAt(state);
    const tr = state.tr;
    if (existing) {
      tr.removeMark(existing.from, existing.to, marks.link).addMark(existing.from, existing.to, mark);
    } else if (!state.selection.empty) {
      tr.addMark(state.selection.from, state.selection.to, mark);
    } else {
      const label = text.trim() || href;
      const { from } = state.selection;
      tr.insert(from, schema.text(label, mark.addToSet(state.selection.$from.marks())));
      tr.setSelection(TextSelection.create(tr.doc, from + label.length));
    }
    dispatch(tr.removeStoredMark(marks.link).scrollIntoView());
    return true;
  };
}

export function removeLink(): Command {
  return (state, dispatch) => {
    const existing = linkAt(state);
    const from = existing?.from ?? state.selection.from;
    const to = existing?.to ?? state.selection.to;
    if (!existing && !state.doc.rangeHasMark(from, to, marks.link)) return false;
    if (dispatch) dispatch(state.tr.removeMark(from, to, marks.link));
    return true;
  };
}

/**
 * Inserta un fragmento de Markdown (imagen, documento, video) en su propio
 * párrafo, como hace la vista Markdown: reemplaza el párrafo actual si está
 * vacío o va después del bloque del cursor. El cursor queda en un párrafo a
 * continuación para seguir escribiendo.
 */
export function insertMarkdownBlock(markdown: string): Command {
  return (state, dispatch) => {
    const blocks: Node[] = [];
    parseMarkdown(markdown).forEach((node) => blocks.push(node));
    if (blocks.length === 0) return false;
    if (!dispatch) return true;

    const tr = state.tr;
    const { $from } = state.selection;
    // Con una imagen seleccionada, $from sigue dentro de su párrafo.
    const depth = $from.depth;
    const parent = $from.node(depth);
    let pos: number;
    if (parent.isTextblock && parent.content.size === 0 && parent.type === nodes.paragraph) {
      pos = $from.before(depth);
      tr.replaceWith(pos, $from.after(depth), blocks);
    } else {
      pos = parent.isTextblock ? $from.after(depth) : state.selection.to;
      tr.insert(pos, blocks);
    }
    let end = pos + blocks.reduce((size, node) => size + node.nodeSize, 0);
    const next = tr.doc.resolve(end).nodeAfter;
    if (!next || !next.isTextblock) {
      tr.insert(end, nodes.paragraph.create());
    }
    end += 1;
    tr.setSelection(TextSelection.create(tr.doc, end));
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/**
 * Cambia un dato de la imagen seleccionada: `alt` (texto alternativo o título del
 * video) o `title` (pie de foto). Vacío lo quita.
 */
export function setImageAttr(name: 'alt' | 'title', value: string): Command {
  return (state, dispatch) => {
    const { selection } = state;
    if (!(selection instanceof NodeSelection) || selection.node.type !== nodes.image) return false;
    if (dispatch) {
      const tr = state.tr.setNodeMarkup(selection.from, undefined, { ...selection.node.attrs, [name]: value || null });
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, selection.from)));
    }
    return true;
  };
}

/** Imagen o video seleccionado, si lo hay. */
export function selectedImage(state: EditorState): Node | null {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.type === nodes.image ? selection.node : null;
}

/**
 * Inserta una tabla de `columns` × `rows` (la primera fila es el encabezado) en su
 * propio bloque y deja el cursor en la primera celda.
 */
export function insertTable(columns = 3, rows = 3): Command {
  return (state, dispatch) => {
    if (isInTable(state)) return false;
    if (!dispatch) return true;
    const row = (type: NodeType) =>
      nodes.table_row.create(null, Array.from({ length: columns }, () => type.createAndFill() ?? type.create()));
    const table = nodes.table.create(null, [
      row(nodes.table_header),
      ...Array.from({ length: rows - 1 }, () => row(nodes.table_cell)),
    ]);
    const { $from } = state.selection;
    const depth = $from.depth;
    const parent = $from.node(depth);
    const tr = state.tr;
    let pos: number;
    if (parent.type === nodes.paragraph && parent.content.size === 0) {
      pos = $from.before(depth);
      tr.replaceWith(pos, $from.after(depth), table);
    } else {
      pos = parent.isTextblock ? $from.after(depth) : state.selection.to;
      tr.insert(pos, table);
    }
    const end = pos + table.nodeSize;
    if (!tr.doc.resolve(end).nodeAfter) tr.insert(end, nodes.paragraph.create());
    // pos + 1: dentro de la tabla; + 1: de la fila; + 1: de la celda.
    tr.setSelection(TextSelection.create(tr.doc, pos + 3));
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** Alineación de la columna del cursor (la de su encabezado), o `null`. */
export function columnAlign(state: EditorState): CellAlign | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const header = rect.table.firstChild;
  const cell = header && rect.left < header.childCount ? header.child(rect.left) : null;
  const align = cell?.attrs.align;
  return align === 'left' || align === 'center' || align === 'right' ? align : null;
}

/**
 * Alinea las columnas seleccionadas: todas sus celdas, porque en Markdown la
 * alineación es de la columna. Repetir la misma la quita.
 */
export function setColumnAlign(align: CellAlign): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (!dispatch) return true;
    const rect = selectedRect(state);
    const next = columnAlign(state) === align ? null : align;
    const tr = state.tr;
    for (let row = 0; row < rect.map.height; row++) {
      for (let col = rect.left; col < rect.right; col++) {
        const pos = rect.map.map[row * rect.map.width + col];
        if (pos === undefined) continue;
        const cell = rect.table.nodeAt(pos);
        if (cell) tr.setNodeMarkup(rect.tableStart + pos, undefined, { ...cell.attrs, align: next });
      }
    }
    dispatch(tr);
    return true;
  };
}

export const tablePlugin: Plugin = tableEditing();

/** Tab en la última celda: agrega una fila y pasa a su primera celda, como en una hoja de cálculo. */
const nextCellOrNewRow: Command = (state, dispatch, view) => {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!dispatch || !view) return true;
  addRowAfter(state, dispatch);
  return goToNextCell(1)(view.state, view.dispatch);
};

/**
 * Enter en una celda: baja a la celda de abajo (al final de su texto). En la última
 * fila sale de la tabla a un párrafo a continuación. Las celdas son de una línea.
 */
const cellBelow: Command = (state, dispatch) => {
  if (!isInTable(state)) return false;
  const $cell = cellAround(state.selection.$head);
  if (!$cell) return false;
  if (!dispatch) return true;
  const $next = nextCell($cell, 'vert', 1);
  const tr = state.tr;
  if ($next?.nodeAfter) {
    tr.setSelection(TextSelection.create(tr.doc, $next.pos + 1 + $next.nodeAfter.content.size));
  } else {
    // $cell está dentro de la fila: la tabla es su abuelo.
    const after = $cell.after(-1);
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  dispatch(tr.scrollIntoView());
  return true;
};

export function insertHorizontalRule(): Command {
  return (state, dispatch) => {
    if (dispatch) dispatch(state.tr.replaceSelectionWith(nodes.horizontal_rule.create()).scrollIntoView());
    return true;
  };
}

/** Atajos de teclado. `Mod` es Ctrl en Windows/Linux y Cmd en macOS. */
export function buildKeymap(onLink: () => void): Plugin {
  // En una celda no hay saltos de línea (Markdown no los admite en tablas).
  const hardBreak: Command = chainCommands(exitCode, (state) => isInTable(state), (state, dispatch) => {
    if (dispatch) dispatch(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());
    return true;
  });
  return keymap({
    'Mod-z': undo,
    'Shift-Mod-z': redo,
    'Mod-y': redo,
    'Mod-b': toggleMark(marks.strong),
    'Mod-i': toggleMark(marks.em),
    'Mod-e': toggleMark(marks.code),
    'Shift-Mod-x': toggleMark(marks.strike),
    'Mod-k': () => {
      onLink();
      return true;
    },
    'Shift-Enter': hardBreak,
    'Mod-Enter': hardBreak,
    Enter: chainCommands(cellBelow, splitListItem(nodes.list_item)),
    // En una tabla, Tab pasa de celda (y agrega fila al final); en una lista, sangra.
    Tab: chainCommands(nextCellOrNewRow, sinkListItem(nodes.list_item)),
    'Shift-Tab': chainCommands(goToNextCell(-1), liftListItem(nodes.list_item)),
    'Mod-Alt-0': setBlock('paragraph'),
    'Mod-Alt-2': setBlock('heading2'),
    'Mod-Alt-3': setBlock('heading3'),
    'Mod-Alt-4': setBlock('heading4'),
    'Shift-Mod-8': wrapInList(nodes.bullet_list),
    'Shift-Mod-9': wrapInList(nodes.ordered_list),
    'Mod-]': toggleBlockquote(),
  });
}

export const baseKeys: Plugin = keymap(baseKeymap);

/** Atajos de Markdown mientras se escribe: `## `, `- `, `1. `, `> `, ``` y `---`. */
export function buildInputRules(): Plugin {
  return inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (match) => ({ level: match[1]?.length ?? 2 })),
      wrappingInputRule(/^\s*[-*+]\s$/, nodes.bullet_list),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        nodes.ordered_list,
        (match) => ({ order: Number(match[1]) }),
        (match, node) => node.childCount + Number(node.attrs.order) === Number(match[1]),
      ),
      wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
      textblockTypeInputRule(/^```$/, nodes.code_block),
      new InputRule(/^---$/, (state, _match, start, end) => {
        const $start = state.doc.resolve(start);
        if ($start.parent.type !== nodes.paragraph || $start.parent.content.size !== end - start) return null;
        const from = $start.before();
        const tr = state.tr.replaceWith(from, $start.after(), [nodes.horizontal_rule.create(), nodes.paragraph.create()]);
        // Cursor en el párrafo nuevo, después de la línea.
        return tr.setSelection(TextSelection.create(tr.doc, from + 2)).scrollIntoView();
      }),
    ],
  });
}
