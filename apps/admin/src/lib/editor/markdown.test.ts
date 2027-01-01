import { describe, expect, it } from 'vitest';
import { canEditVisually, isSafeHref, parseMarkdown, serializeMarkdown } from './markdown.ts';

function roundTrip(markdown: string): string {
  return serializeMarkdown(parseMarkdown(markdown));
}

describe('parseMarkdown y serializeMarkdown', () => {
  it('conservan el Markdown que escribe el propio editor', () => {
    const markdown = [
      '## Título',
      '',
      'Texto con **negrita**, *cursiva*, `código` y un [enlace](https://example.com).',
      '',
      '- uno',
      '- dos',
      '',
      '1. primero',
      '2. segundo',
      '',
      '> Una cita',
      '',
      '---',
      '',
      '```',
      'const a = 1;',
      '```',
    ].join('\n');
    expect(roundTrip(markdown)).toBe(markdown);
  });

  it('conservan imágenes, documentos y videos de la biblioteca', () => {
    const markdown = [
      '![Foto del equipo](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)',
      '',
      '[Informe anual (PDF, 2.4 MB)](media:7c9e6679-7425-40de-944b-e07fc1f90ae7.pdf)',
      '',
      '![Entrevista](youtube:dQw4w9WgXcQ)',
    ].join('\n');
    expect(roundTrip(markdown)).toBe(markdown);
  });

  it('escapan el texto que, si no, se publicaría con formato', () => {
    const doc = parseMarkdown('x');
    const text = doc.type.schema.text('2 * 3 = 6, [nota], &copy; y <https://example.com>');
    const paragraph = doc.type.schema.node('paragraph', null, [text]);
    const markdown = serializeMarkdown(doc.type.schema.node('doc', null, [paragraph]));
    expect(markdown).toBe('2 \\* 3 = 6, \\[nota\\], \\&copy; y \\<https://example.com>');
    expect(parseMarkdown(markdown).textContent).toBe('2 * 3 = 6, [nota], &copy; y <https://example.com>');
  });

  it('conservan el tachado y las tablas con su alineación', () => {
    const markdown = [
      'Antes ~~tachado~~ después',
      '',
      '| Nombre | Cantidad | Nota |',
      '| :--- | ---: | :---: |',
      '| **Uno** | 1 | a \\| b |',
      '| Dos | 2 |  |',
    ].join('\n');
    expect(roundTrip(markdown)).toBe(markdown);
  });

  it('completa las filas cortas de una tabla', () => {
    expect(roundTrip('| a | b |\n| - | - |\n| 1 |')).toBe('| a | b |\n| --- | --- |\n| 1 |  |');
  });

  it('una tabla dentro de una lista conserva la sangría en cada fila', () => {
    const markdown = '- Lista\n\n  | a |\n  | --- |\n  | 1 |';
    expect(canEditVisually(markdown)).toBe(true);
    expect(roundTrip(markdown)).toContain('  | --- |');
  });

  it('un texto vacío da un documento con un párrafo vacío', () => {
    const doc = parseMarkdown('');
    expect(doc.childCount).toBe(1);
    expect(serializeMarkdown(doc)).toBe('');
  });
});

describe('canEditVisually', () => {
  it('acepta lo que el editor sabe representar, aunque lo reescriba distinto', () => {
    expect(canEditVisually('')).toBe(true);
    expect(canEditVisually('# Título\n\nUna línea\npartida en dos.\n\n* lista con asterisco\n\n__negrita__')).toBe(true);
    expect(canEditVisually('Visita example.com o https://example.com')).toBe(true);
    expect(canEditVisually('![Foto](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)\n\n![Video](youtube:dQw4w9WgXcQ)')).toBe(true);
  });

  it('acepta tablas y tachado', () => {
    expect(canEditVisually('| a | b |\n| - | - |\n| 1 | 2 |')).toBe(true);
    expect(canEditVisually('| a | b |\n| :-: | --: |\n| 1 | |\n| 2 | 3 |')).toBe(true);
    expect(canEditVisually('Precio ~~antes~~ ahora')).toBe(true);
  });

  it('rechaza lo que el editor cambiaría: dos listas seguidas con distinta viñeta se unirían', () => {
    expect(canEditVisually('* uno\n+ dos')).toBe(false);
  });
});

describe('isSafeHref', () => {
  it('rechaza los esquemas que markdown-it no publica', () => {
    expect(isSafeHref('https://example.com')).toBe(true);
    expect(isSafeHref('mailto:hola@example.com')).toBe(true);
    expect(isSafeHref('media:7c9e6679-7425-40de-944b-e07fc1f90ae7.pdf')).toBe(true);
    expect(isSafeHref('javascript:alert(1)')).toBe(false);
    expect(isSafeHref(' JavaScript:alert(1)')).toBe(false);
    expect(isSafeHref('data:text/html,hola')).toBe(false);
  });
});
