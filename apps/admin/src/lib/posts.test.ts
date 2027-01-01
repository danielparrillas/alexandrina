import { describe, expect, it } from 'vitest';
import { documentLabel, linkHref, postTitle, slugify, youtubeId } from './posts.ts';

describe('slugify', () => {
  it('quita acentos, pasa a minúsculas y separa con guiones', () => {
    expect(slugify('Informe de resultados 2026')).toBe('informe-de-resultados-2026');
    expect(slugify('  Año nuevo: ¡Más ciencia!  ')).toBe('ano-nuevo-mas-ciencia');
  });

  it('no deja guiones al inicio ni al final, tampoco al recortar a 80 caracteres', () => {
    const slug = slugify(`${'palabra '.repeat(20)}final`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).not.toMatch(/^-|-$/);
    expect(slugify('---')).toBe('');
  });
});

describe('youtubeId', () => {
  const id = 'dQw4w9WgXcQ';

  it('acepta las formas habituales de enlace', () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://m.youtube.com/watch?v=${id}&t=42s`,
      `https://youtu.be/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
      `  ${id}  `,
    ]) {
      expect(youtubeId(url), url).toBe(id);
    }
  });

  it('rechaza otros sitios y IDs mal formados', () => {
    expect(youtubeId(`https://example.com/watch?v=${id}`)).toBeNull();
    expect(youtubeId('https://www.youtube.com/watch?v=corto')).toBeNull();
    expect(youtubeId('no es un enlace')).toBeNull();
    expect(youtubeId('')).toBeNull();
  });
});

describe('documentLabel', () => {
  it('muestra la extensión en mayúsculas y el tamaño', () => {
    expect(documentLabel('informe-anual.pdf', '2.4 MB')).toBe('PDF, 2.4 MB');
    expect(documentLabel('datos.final.xlsx', '10 KB')).toBe('XLSX, 10 KB');
  });
});

describe('postTitle', () => {
  it('usa el idioma pedido y, si falta, cualquier traducción', () => {
    const translations = { es: { title: 'Hola' }, en: { title: 'Hello' } };
    expect(postTitle(translations, 'en')).toBe('Hello');
    expect(postTitle({ es: { title: 'Solo español' } }, 'en')).toBe('Solo español');
    expect(postTitle({}, 'es')).toBe('');
  });
});

describe('linkHref', () => {
  it('deja tal cual las direcciones completas, los correos y las rutas del sitio', () => {
    expect(linkHref(' https://example.com/a?b=1 ')).toBe('https://example.com/a?b=1');
    expect(linkHref('mailto:hola@example.com')).toBe('mailto:hola@example.com');
    expect(linkHref('tel:+34600000000')).toBe('tel:+34600000000');
    expect(linkHref('/noticias/mi-post')).toBe('/noticias/mi-post');
    expect(linkHref('#contacto')).toBe('#contacto');
  });

  it('completa los dominios sueltos y los correos', () => {
    expect(linkHref('example.com')).toBe('https://example.com');
    expect(linkHref('www.example.com/informe.pdf')).toBe('https://www.example.com/informe.pdf');
    expect(linkHref('hola@example.com')).toBe('mailto:hola@example.com');
  });

  it('rechaza lo que no es una dirección', () => {
    expect(linkHref('')).toBeNull();
    expect(linkHref('hola mundo')).toBeNull();
    expect(linkHref('javascript:alert(1)')).toBeNull();
    expect(linkHref('data:text/html,hola')).toBeNull();
    expect(linkHref('https://')).toBeNull();
    expect(linkHref('palabra')).toBeNull();
  });
});
