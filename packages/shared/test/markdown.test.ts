import { describe, expect, it } from 'vitest';
import { extractMediaKeys, renderMarkdown } from '../src/markdown.ts';

const MEDIA = 'https://media.example.com';
const IMAGE_KEY = '0f8fad5b-d9cb-469f-a165-70867728950e.png';
const PDF_KEY = '7c9e6679-7425-40de-944b-e07fc1f90ae7.pdf';
const render = (content: string) => renderMarkdown(content, { mediaUrl: MEDIA, videoFallbackTitle: 'Video' });

describe('renderMarkdown', () => {
  it('escapa el HTML del autor', () => {
    const html = render('<script>alert(1)</script>\n\n<iframe src="https://example.com"></iframe>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<iframe');
    expect(html).toContain('&lt;script&gt;');
  });

  it('convierte las imágenes de la biblioteca en direcciones de MEDIA_URL', () => {
    const html = render(`![Gráfico "anual"](media:${IMAGE_KEY})`);
    expect(html).toContain(`<img src="${MEDIA}/${IMAGE_KEY}" alt="Gráfico &quot;anual&quot;" loading="lazy" decoding="async">`);
  });

  it('una imagen sola con título lleva pie de foto en un <figure>, sin <p> alrededor', () => {
    const html = render(`Antes\n\n![Equipo](media:${IMAGE_KEY} "El equipo <2026>")\n\nDespués`);
    expect(html).toContain(
      `<figure><img src="${MEDIA}/${IMAGE_KEY}" alt="Equipo" loading="lazy" decoding="async"><figcaption>El equipo &lt;2026&gt;</figcaption></figure>`,
    );
    expect(html).not.toMatch(/<p>\s*<figure>/);
    expect(html).toContain('<p>Antes</p>');
  });

  it('sin título, o con texto en el mismo párrafo, la imagen no lleva pie', () => {
    expect(render(`![Equipo](media:${IMAGE_KEY})`)).not.toContain('<figure>');
    const inline = render(`Mira ![Equipo](media:${IMAGE_KEY} "Pie") aquí`);
    expect(inline).not.toContain('<figure>');
    expect(inline).toContain('<p>Mira <img');
  });

  it('publica el tachado y las tablas de GFM', () => {
    expect(render('~~antes~~')).toContain('<s>antes</s>');
    const table = render('| a | b |\n| :- | -: |\n| 1 | 2 |');
    expect(table).toContain('<th style="text-align:left">a</th>');
    expect(table).toContain('<td style="text-align:right">2</td>');
  });

  it('acepta una base con barra final', () => {
    const html = renderMarkdown(`![x](media:${IMAGE_KEY})`, { mediaUrl: `${MEDIA}/` });
    expect(html).toContain(`src="${MEDIA}/${IMAGE_KEY}"`);
  });

  it('enlaza los documentos de la biblioteca', () => {
    const html = render(`[Informe (PDF, 2.4 MB)](media:${PDF_KEY})`);
    expect(html).toContain(`<a href="${MEDIA}/${PDF_KEY}">Informe (PDF, 2.4 MB)</a>`);
  });

  it('inserta YouTube solo con youtube-nocookie.com', () => {
    const html = render('![Presentación](youtube:dQw4w9WgXcQ)');
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(html).toContain('title="Presentación"');
    expect(render('![](youtube:dQw4w9WgXcQ)')).toContain('title="Video"');
  });

  it('descarta claves y videos inválidos', () => {
    expect(render('![x](media:../secreto.png)')).not.toContain('<img');
    expect(render('![x](youtube:"><script>)')).not.toContain('<iframe');
    expect(render('[doc](media:no-es-una-clave)')).toContain('href="#"');
    expect(render('[video](youtube:dQw4w9WgXcQ)')).toContain('href="#"');
  });

  it('no carga imágenes externas: solo deja su texto', () => {
    const html = render('![logo ajeno](https://example.com/logo.png)');
    expect(html).not.toContain('<img');
    expect(html).toContain('logo ajeno');
  });

  it('rechaza enlaces javascript:', () => {
    expect(render('[clic](javascript:alert(1))')).not.toContain('href="javascript:');
  });
});

describe('extractMediaKeys', () => {
  it('devuelve cada clave usada una sola vez e ignora las inválidas', () => {
    const content = `![a](media:${IMAGE_KEY}) [b](media:${PDF_KEY}) ![c](media:${IMAGE_KEY}) [d](media:otra-cosa)`;
    expect(extractMediaKeys(content).sort()).toEqual([IMAGE_KEY, PDF_KEY].sort());
  });
});
