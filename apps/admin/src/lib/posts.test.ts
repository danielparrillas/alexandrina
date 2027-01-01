import { describe, expect, it } from 'vitest';
import { apiIssues, type DraftFields, documentLabel, draftIssues, groupChangedPosts, linkHref, postTitle, slugify, youtubeId } from './posts.ts';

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

const empty: DraftFields = { title: '', slug: '', excerpt: '', content: '', coverAlt: '' };
const titled: DraftFields = { ...empty, title: 'Hola', slug: 'hola' };

describe('draftIssues', () => {
  // Regresión: un post nuevo con contenido y sin título mostraba «Revisa los campos
  // marcados» sin marcar ningún campo (la API solo decía «falta al menos un idioma»).
  it('marca el título cuando el texto no tiene título, en vez de descartarlo', () => {
    const issues = draftIssues({ es: { ...empty, content: 'Texto' }, en: empty }, ['es', 'en'], true);
    expect(issues).toEqual([{ locale: 'es', field: 'title', reason: 'required' }]);
  });

  it('un post nuevo vacío pide el título en el primer idioma dado (la pestaña actual)', () => {
    expect(draftIssues({ es: empty, en: empty }, ['en', 'es'], true)).toEqual([
      { locale: 'en', field: 'title', reason: 'required' },
    ]);
  });

  it('una traducción sin nada no es un error si otra tiene título', () => {
    expect(draftIssues({ es: titled, en: empty }, ['es', 'en'], true)).toEqual([]);
    expect(draftIssues({ es: titled, en: empty }, ['es', 'en'], false)).toEqual([]);
  });

  it('avisa del error en otro idioma', () => {
    const issues = draftIssues({ es: titled, en: { ...empty, excerpt: 'Summary' } }, ['es', 'en'], false);
    expect(issues).toEqual([{ locale: 'en', field: 'title', reason: 'required' }]);
  });

  it('revisa la dirección', () => {
    expect(draftIssues({ es: { ...titled, slug: '' } }, ['es'], false)).toEqual([
      { locale: 'es', field: 'slug', reason: 'required' },
    ]);
    expect(draftIssues({ es: { ...titled, slug: 'Mi Post' } }, ['es'], false)).toEqual([
      { locale: 'es', field: 'slug', reason: 'slug' },
    ]);
  });
});

describe('apiIssues', () => {
  it('reparte las rutas de la API por idioma y campo', () => {
    expect(apiIssues(['translations.en.slug', 'author', 'coverImage'])).toEqual([
      { locale: 'en', field: 'slug', reason: 'invalid' },
      { locale: null, field: 'author', reason: 'invalid' },
      { locale: null, field: 'coverImage', reason: 'invalid' },
    ]);
  });

  it('en la petición de una sola traducción, el campo es de ese idioma', () => {
    expect(apiIssues(['slug'], 'en')).toEqual([{ locale: 'en', field: 'slug', reason: 'invalid' }]);
  });

  it('un idioma desconocido en la ruta no se toma como idioma', () => {
    expect(apiIssues(['translations.xx.slug'])[0]?.locale).toBeNull();
  });
});

describe('groupChangedPosts', () => {
  it('junta las traducciones de un mismo post y conserva el orden de llegada', () => {
    const groups = groupChangedPosts(
      [
        { postId: 'a', locale: 'en', title: 'Hello', status: 'PUBLISHED' },
        { postId: 'b', locale: 'es', title: 'Otro', status: 'DRAFT' },
        { postId: 'a', locale: 'es', title: 'Hola', status: 'PUBLISHED' },
      ],
      'es',
    );
    expect(groups.map((g) => g.postId)).toEqual(['a', 'b']);
    expect(groups[0]?.translations).toEqual([
      { locale: 'en', status: 'PUBLISHED' },
      { locale: 'es', status: 'PUBLISHED' },
    ]);
  });

  it('usa el título en el idioma del panel si esa traducción cambió, si no el de la primera', () => {
    const changes = [
      { postId: 'a', locale: 'en', title: 'Hello', status: 'PUBLISHED' as const },
      { postId: 'a', locale: 'es', title: 'Hola', status: 'PUBLISHED' as const },
    ];
    expect(groupChangedPosts(changes, 'es')[0]?.title).toBe('Hola');
    expect(groupChangedPosts(changes, 'en')[0]?.title).toBe('Hello');
    expect(groupChangedPosts(changes.slice(0, 1), 'es')[0]?.title).toBe('Hello');
  });
});
