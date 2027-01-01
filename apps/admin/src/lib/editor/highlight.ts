// Coloreado del Markdown en la vista de texto: parte cada línea en trozos con su clase
// (marca de título, lista, enlace, código…). Solo colorea: no valida ni cambia el texto,
// y la suma de los trozos de una línea es siempre la línea original, porque el editor los
// dibuja detrás del textarea, letra por letra en el mismo lugar.

export type TokenKind =
  /** `#`, `-`, `1.`, `>`: marcas de bloque al inicio de la línea. */
  | 'marker'
  /** Texto de un título. */
  | 'heading'
  /** `**`, `*`, `_`, `~~`, `|` de las tablas, corchetes y paréntesis de un enlace, comillas invertidas. */
  | 'punct'
  /** Dirección de un enlace. */
  | 'url'
  /** `media:<clave>` y `youtube:<id>`: archivos de la biblioteca y videos. */
  | 'media'
  /** Código en línea o en bloque. */
  | 'code'
  /** `---`, `***`: línea separadora. */
  | 'rule'
  /** `\*`: carácter escapado. */
  | 'escape'
  | 'text';

export type Token = { kind: TokenKind; text: string };

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const HEADING = /^(\s{0,3}#{1,6})(\s.*)?$/;
// Citas y listas, anidadas: `> - `, `  1. `…
const BLOCK_PREFIX = /^(\s*(?:>\s?)*)(\s*(?:[-*+]|\d{1,9}[.)])(?:\s+|$))?/;
// `![alt](src "título")` o `[texto](dirección)`, sin anidar.
const LINK = /(!?\[)([^\]\n]*)(\]\()([^)\s]*)((?:\s+"[^"\n]*")?\))/y;
const CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/y;
const ESCAPE = /\\[!-/:-@[-`{-~]/y;
const AUTOLINK = /<[a-z][a-z0-9+.-]*:[^\s<>]*>/iy;
const EMPHASIS = /\*+|_+|~~/y;
// Separadores de columna de una tabla (el `\|` escapado se colorea antes como escape).
const PIPE = /\|/y;
// Fila de alineación de una tabla: `| :--- | ---: |`.
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function push(tokens: Token[], kind: TokenKind, text: string) {
  if (!text) return;
  const last = tokens.at(-1);
  if (last && last.kind === kind) last.text += text;
  else tokens.push({ kind, text });
}

function match(pattern: RegExp, line: string, index: number): RegExpExecArray | null {
  pattern.lastIndex = index;
  return pattern.exec(line);
}

function isWord(char: string | undefined): boolean {
  return char !== undefined && /[\p{L}\p{N}]/u.test(char);
}

/** Trozos de texto con formato en línea: enlaces, código, énfasis y escapes. */
function inline(tokens: Token[], line: string, base: TokenKind = 'text') {
  let i = 0;
  while (i < line.length) {
    const escape = match(ESCAPE, line, i);
    if (escape) {
      push(tokens, 'escape', escape[0]);
      i += escape[0].length;
      continue;
    }
    const code = match(CODE, line, i);
    if (code) {
      const ticks = code[1] ?? '';
      push(tokens, 'punct', ticks);
      push(tokens, 'code', code[2] ?? '');
      push(tokens, 'punct', ticks);
      i += code[0].length;
      continue;
    }
    const link = match(LINK, line, i);
    if (link) {
      const [, open = '', label = '', middle = '', href = '', close = ''] = link;
      push(tokens, 'punct', open);
      inline(tokens, label, base);
      push(tokens, 'punct', middle);
      push(tokens, /^(media|youtube):/.test(href) ? 'media' : 'url', href);
      push(tokens, 'punct', close);
      i += link[0].length;
      continue;
    }
    const pipe = match(PIPE, line, i);
    if (pipe) {
      push(tokens, 'punct', pipe[0]);
      i += 1;
      continue;
    }
    const autolink = match(AUTOLINK, line, i);
    if (autolink) {
      push(tokens, 'url', autolink[0]);
      i += autolink[0].length;
      continue;
    }
    const emphasis = match(EMPHASIS, line, i);
    // Un `_` dentro de una palabra (`mi_archivo`) no es cursiva.
    if (emphasis && !(emphasis[0].startsWith('_') && isWord(line[i - 1]) && isWord(line[i + emphasis[0].length]))) {
      push(tokens, 'punct', emphasis[0]);
      i += emphasis[0].length;
      continue;
    }
    push(tokens, base, line[i] ?? '');
    i += 1;
  }
}

/** Los trozos de cada línea del texto, en orden. */
export function highlightMarkdown(source: string): Token[][] {
  let fence: string | null = null;
  return source.split('\n').map((line) => {
    const tokens: Token[] = [];
    const fenceMatch = line.match(FENCE);
    if (fence !== null) {
      // Cierra con la misma marca, al menos igual de larga.
      const marker = fenceMatch?.[1] ?? '';
      const closes = marker[0] === fence[0] && marker.length >= fence.length && !line.slice(fenceMatch?.[0].length).trim();
      if (closes) {
        fence = null;
        push(tokens, 'punct', line);
      } else {
        push(tokens, 'code', line);
      }
      return tokens;
    }
    if (fenceMatch) {
      fence = fenceMatch[1] ?? '```';
      push(tokens, 'punct', fenceMatch[0]);
      push(tokens, 'code', line.slice(fenceMatch[0].length));
      return tokens;
    }
    if (line.includes('|') && TABLE_DELIMITER.test(line)) {
      push(tokens, 'punct', line);
      return tokens;
    }
    if (RULE.test(line)) {
      push(tokens, 'rule', line);
      return tokens;
    }
    const heading = line.match(HEADING);
    if (heading) {
      push(tokens, 'marker', heading[1] ?? '');
      inline(tokens, heading[2] ?? '', 'heading');
      return tokens;
    }
    const prefix = line.match(BLOCK_PREFIX);
    const quote = prefix?.[1] ?? '';
    const list = prefix?.[2] ?? '';
    push(tokens, /\S/.test(quote) ? 'marker' : 'text', quote);
    push(tokens, list ? 'marker' : 'text', list);
    inline(tokens, line.slice(quote.length + list.length));
    return tokens;
  });
}
