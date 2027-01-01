import { describe, expect, it } from 'vitest';
import { highlightMarkdown, type Token } from './highlight.ts';

function kinds(line: Token[] | undefined): string[] {
  return (line ?? []).map((t) => `${t.kind}:${t.text}`);
}

describe('highlightMarkdown', () => {
  it('cada línea se reconstruye exactamente con sus trozos', () => {
    const source = [
      '## Título con **negrita**',
      '',
      'Texto con *cursiva*, `código`, \\* escapado y mi_archivo_largo.',
      '- uno',
      '  1. anidado',
      '> cita con [enlace](https://example.com "título")',
      '![Foto](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)',
      '---',
      '```js',
      'const a = `x`; // **no es negrita**',
      '```',
      '<https://example.com> [roto](',
      '   ',
    ].join('\n');
    const lines = highlightMarkdown(source);
    expect(lines.map((tokens) => tokens.map((t) => t.text).join(''))).toEqual(source.split('\n'));
  });

  it('colorea las marcas de bloque y el texto de los títulos', () => {
    const [heading, list, quote] = highlightMarkdown('## Hola\n- uno\n> dos');
    expect(kinds(heading)).toEqual(['marker:##', 'heading: Hola']);
    expect(kinds(list)).toEqual(['marker:- ', 'text:uno']);
    expect(kinds(quote)).toEqual(['marker:> ', 'text:dos']);
  });

  it('distingue los archivos de la biblioteca de las direcciones web', () => {
    const [media, link] = highlightMarkdown('[Informe](media:abc.pdf)\n[Web](https://example.com)');
    expect(kinds(media)).toEqual(['punct:[', 'text:Informe', 'punct:](', 'media:media:abc.pdf', 'punct:)']);
    expect(kinds(link)).toContain('url:https://example.com');
  });

  it('dentro de un bloque de código no colorea nada más, hasta que se cierra', () => {
    const lines = highlightMarkdown('```\n**a** [b](c)\n```\n**d**');
    expect(kinds(lines[1])).toEqual(['code:**a** [b](c)']);
    expect(kinds(lines[2])).toEqual(['punct:```']);
    expect(kinds(lines[3])).toEqual(['punct:**', 'text:d', 'punct:**']);
  });

  it('colorea el tachado y las tablas', () => {
    const [strike, header, delimiter, row] = highlightMarkdown('~~no~~\n| a | b |\n| :-- | --: |\n| 1 \\| 2 | 3 |');
    expect(kinds(strike)).toEqual(['punct:~~', 'text:no', 'punct:~~']);
    expect(kinds(header)).toEqual(['punct:|', 'text: a ', 'punct:|', 'text: b ', 'punct:|']);
    expect(kinds(delimiter)).toEqual(['punct:| :-- | --: |']);
    expect(kinds(row)).toContain('escape:\\|');
  });

  it('un guion bajo dentro de una palabra no es cursiva', () => {
    const [line] = highlightMarkdown('mi_archivo _cursiva_');
    expect(kinds(line)).toEqual(['text:mi_archivo ', 'punct:_', 'text:cursiva', 'punct:_']);
  });
});
