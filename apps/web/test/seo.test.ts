import { describe, expect, it } from 'vitest';
import { jsonLdHtml, ogLocale, pickShareImage, postLd, shareImageType } from '../src/lib/seo.ts';

const site = { name: 'Mi sitio', url: 'https://www.example.com/' };

describe('imagen para compartir', () => {
  it('solo acepta PNG y JPG', () => {
    expect(shareImageType('a.png')).toBe('image/png');
    expect(shareImageType('a.JPG')).toBe('image/jpeg');
    expect(shareImageType('a.jpeg')).toBe('image/jpeg');
    expect(shareImageType('a.webp')).toBeUndefined();
    expect(shareImageType('a.avif')).toBeUndefined();
  });

  it('elige la primera que sirve y, si ninguna sirve, ninguna', () => {
    const webp = { key: 'portada.webp', alt: 'Portada' };
    const jpg = { key: 'sitio.jpg', alt: 'Mi sitio' };
    expect(pickShareImage(webp, jpg)).toBe(jpg);
    expect(pickShareImage(undefined, jpg)).toBe(jpg);
    expect(pickShareImage(webp, undefined)).toBeUndefined();
  });
});

describe('metadatos', () => {
  it('convierte el formato regional al de og:locale', () => {
    expect(ogLocale('es-SV')).toBe('es_SV');
    expect(ogLocale('en-US')).toBe('en_US');
  });

  it('completa el país cuando el formato regional no lo trae', () => {
    expect(ogLocale('es')).toBe('es_ES');
    expect(ogLocale('en')).toBe('en_US');
  });

  it('el JSON-LD no puede cerrar la etiqueta <script> aunque un título lo intente', () => {
    const html = jsonLdHtml([postLd({ headline: '</script><script>alert(1)</script>', url: 'https://www.example.com/a', dateModified: '2026-12-01', inLanguage: 'es', site })]);
    expect(html).not.toContain('<');
    expect(html).not.toContain('>');
    expect(JSON.parse(html)['@graph'][0].headline).toBe('</script><script>alert(1)</script>');
  });

  it('un post sin autor lo firma el sitio', () => {
    expect(postLd({ headline: 'Título', url: 'https://www.example.com/a', dateModified: '2026-12-01', inLanguage: 'es', site }).author).toEqual({
      '@type': 'Organization',
      name: 'Mi sitio',
      url: 'https://www.example.com/',
    });
  });
});
