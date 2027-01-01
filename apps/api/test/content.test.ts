import { describe, expect, it } from 'vitest';
import { call, createPost, createSection, errorCode, json, loginAs, siteState, sql } from './helpers.ts';

describe('posts públicos', () => {
  it('nunca devuelve borradores ni posts publicados solo en otro idioma', async () => {
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    await createPost(cookie, sectionId, { es: { slug: 'publicado', status: 'PUBLISHED' }, en: { slug: 'draft-en' } });
    await createPost(cookie, sectionId, { es: { slug: 'borrador' } });

    const es = await json(call('/public/posts?locale=es'));
    expect(es.items.map((p: any) => p.slug)).toEqual(['publicado']);
    expect(es.items[0].alternates).toEqual([]);

    const en = await json(call('/public/posts?locale=en'));
    expect(en.items).toEqual([]);
  });

  it('enlaza las traducciones publicadas en los demás idiomas', async () => {
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    await createPost(cookie, sectionId, { es: { slug: 'hola', status: 'PUBLISHED' }, en: { slug: 'hello', status: 'PUBLISHED' } });
    const es = await json(call('/public/posts?locale=es'));
    expect(es.items[0].alternates).toEqual([{ locale: 'en', sectionSlug: 'general-en', slug: 'hello' }]);
    expect(es.items[0].section).toEqual({ key: 'general', slug: 'general-es' });
  });

  it('el autor es opcional y es el que se escribe en el post, no el de la cuenta', async () => {
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    const post = await createPost(cookie, sectionId, { es: { slug: 'con-autor', status: 'PUBLISHED' } });
    expect(post.author).toBeNull();
    const before = await json(call('/public/posts?locale=es'));
    expect(before.items[0].author).toBeNull();

    await sql('UPDATE site_state SET last_changed_at = NULL').run();
    const signed = await call(`/admin/posts/${post.id}`, { method: 'PUT', cookie, json: { sectionId, author: '  Redacción  ', coverImage: null } });
    expect((await json(signed)).author).toBe('Redacción');
    expect((await json(call('/public/posts?locale=es'))).items[0].author).toBe('Redacción');
    // Cambia lo que muestra el sitio: queda pendiente de publicar.
    expect((await siteState()).last_changed_at).not.toBeNull();

    // Vacío equivale a quitar la firma.
    await call(`/admin/posts/${post.id}`, { method: 'PUT', cookie, json: { sectionId, author: '   ', coverImage: null } });
    expect((await json(call('/public/posts?locale=es'))).items[0].author).toBeNull();
  });

  it('exige un idioma activo', async () => {
    expect(await errorCode(call('/public/posts'))).toBe('LOCALE_INACTIVE');
    expect(await errorCode(call('/public/posts?locale=fr'))).toBe('LOCALE_INACTIVE');
    expect(await errorCode(call('/public/sections'))).toBe('LOCALE_INACTIVE');
  });
});

describe('slugs', () => {
  it('dos posts comparten slug en idiomas distintos, pero no en el mismo', async () => {
    const { cookie } = await loginAs('EDITOR');
    const admin = await loginAs('ADMIN');
    const sectionId = await createSection(admin.cookie);
    await createPost(cookie, sectionId, { es: { slug: 'mismo' } });
    await createPost(cookie, sectionId, { en: { slug: 'mismo' } });

    const repeated = await call('/admin/posts', {
      cookie,
      json: { sectionId, coverImage: null, translations: { es: { slug: 'mismo', title: 'Otro', excerpt: '', content: '' } } },
    });
    expect(repeated.status).toBe(409);
    expect(await errorCode(repeated)).toBe('SLUG_TAKEN');
  });

  it('el slug y la sección quedan fijos tras la primera publicación', async () => {
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    const other = await createSection(cookie, 'otra');
    const post = await createPost(cookie, sectionId, { es: { slug: 'fijo', status: 'PUBLISHED' } });

    const rename = await call(`/admin/posts/${post.id}/translations/es`, {
      method: 'PUT',
      cookie,
      json: { slug: 'nuevo', title: 'Fijo', excerpt: '', content: '', status: 'DRAFT' },
    });
    expect(await errorCode(rename)).toBe('SLUG_LOCKED');

    const move = await call(`/admin/posts/${post.id}`, { method: 'PUT', cookie, json: { sectionId: other, author: null, coverImage: null } });
    expect(await errorCode(move)).toBe('SECTION_LOCKED');
  });
});

describe('idiomas', () => {
  it('no se puede activar un idioma si alguna sección no lo tiene', async () => {
    const { cookie } = await loginAs('ADMIN');
    const current = await json(call('/admin/settings', { cookie }));
    const onlyEs = { ...current.settings, enabledLocales: ['es'] };
    expect((await call('/admin/settings', { method: 'PUT', cookie, json: onlyEs })).status).toBe(200);

    // Sección creada con solo español activo.
    const created = await call('/admin/sections', {
      cookie,
      json: { key: 'solo-es', icon: 'folder', sortOrder: 0, translations: { es: { slug: 'solo', name: 'Solo', description: 'Solo español' } } },
    });
    expect(created.status).toBe(201);

    const activate = await call('/admin/settings', { method: 'PUT', cookie, json: { ...onlyEs, enabledLocales: ['es', 'en'] } });
    expect(activate.status).toBe(409);
    const body = await json(activate);
    expect(body.error.code).toBe('LOCALE_MISSING_SECTIONS');
    expect(body.error.details.missing).toEqual({ en: ['solo-es'] });
  });
});

describe('acerca de', () => {
  it('se guarda aparte, se publica en la configuración y marca el sitio con cambios', async () => {
    const { cookie } = await loginAs('ADMIN');
    const about = { es: '## Quiénes somos\n\nTexto.', en: '## About us\n\nText.' };
    const saved = await call('/admin/settings/about', { method: 'PUT', cookie, json: { about } });
    expect(saved.status).toBe(200);
    expect((await json(saved)).about).toEqual(about);
    expect((await json(call('/public/settings'))).about).toEqual(about);
    expect((await siteState())?.last_changed_at).not.toBeNull();
  });

  it('guardar la configuración no borra «Acerca de», y vaciarlo lo quita', async () => {
    const { cookie } = await loginAs('ADMIN');
    await call('/admin/settings/about', { method: 'PUT', cookie, json: { about: { es: 'Texto.' } } });
    const current = await json(call('/admin/settings', { cookie }));
    // Aunque llegue otro texto (una pestaña abierta desde antes), la configuración no lo cambia.
    const stale = { ...current.settings, about: { es: 'Texto viejo.' }, tagline: { es: 'Lema' } };
    expect((await call('/admin/settings', { method: 'PUT', cookie, json: stale })).status).toBe(200);
    expect((await json(call('/public/settings'))).about).toEqual({ es: 'Texto.' });

    const cleared = await call('/admin/settings/about', { method: 'PUT', cookie, json: { about: {} } });
    expect((await json(cleared)).about).toEqual({});
    expect((await json(call('/public/settings'))).about).toBeUndefined();
  });

  it('exige el idioma principal y archivos que existan en la biblioteca', async () => {
    const { cookie } = await loginAs('ADMIN');
    const onlyEn = await call('/admin/settings/about', { method: 'PUT', cookie, json: { about: { en: 'Text.' } } });
    expect(onlyEn.status).toBe(400);
    expect((await json(onlyEn)).error.details).toEqual([{ path: 'about.es', message: expect.any(String) }]);

    const missing = '0f8fad5b-d9cb-469f-a165-70867728950e.png';
    const withMedia = call('/admin/settings/about', { method: 'PUT', cookie, json: { about: { es: `![x](media:${missing})` } } });
    expect(await errorCode(withMedia)).toBe('MEDIA_NOT_FOUND');
  });

  it('una sección no puede usar la dirección de «Acerca de»', async () => {
    const { cookie } = await loginAs('ADMIN');
    const response = await call('/admin/sections', {
      cookie,
      json: { key: 'acerca', icon: 'folder', sortOrder: 0, translations: { es: { slug: 'acerca-de', name: 'Acerca', description: 'x' } } },
    });
    expect(response.status).toBe(400);
  });
});

describe('roles', () => {
  it('un EDITOR recibe 403 al gestionar secciones, usuarios o configuración', async () => {
    const admin = await loginAs('ADMIN');
    const sectionId = await createSection(admin.cookie);
    const { cookie } = await loginAs('EDITOR');

    const attempts = [
      call('/admin/sections', { cookie, json: { key: 'x', icon: 'folder', sortOrder: 0, translations: {} } }),
      call(`/admin/sections/${sectionId}`, { method: 'DELETE', cookie }),
      call('/admin/users', { cookie }),
      call('/admin/users', { cookie, json: { email: 'otra@example.com', name: 'Otra', role: 'EDITOR' } }),
      call('/admin/settings', { cookie }),
      call('/admin/settings', { method: 'PUT', cookie, json: {} }),
      call('/admin/settings/about', { method: 'PUT', cookie, json: { about: { es: 'Texto.' } } }),
    ];
    for (const response of await Promise.all(attempts)) expect(response.status).toBe(403);

    // Pero sí puede leer las secciones para el editor de posts.
    expect((await call('/admin/sections', { cookie })).status).toBe(200);
  });

  it('no se puede desactivar ni degradar al último ADMIN activo', async () => {
    const admin = await loginAs('ADMIN');
    const demote = await call(`/admin/users/${admin.id}`, { method: 'PATCH', cookie: admin.cookie, json: { role: 'EDITOR' } });
    expect(await errorCode(demote)).toBe('LAST_ADMIN');
    const deactivate = await call(`/admin/users/${admin.id}`, { method: 'PATCH', cookie: admin.cookie, json: { isActive: false } });
    expect(await errorCode(deactivate)).toBe('LAST_ADMIN');
  });

  it('un ADMIN autoriza un correo nuevo con emailVerified', async () => {
    const admin = await loginAs('ADMIN');
    const created = await call('/admin/users', { cookie: admin.cookie, json: { email: 'Nueva@Example.com', name: 'Nueva', role: 'EDITOR' } });
    expect(created.status).toBe(201);
    const row = await sql('SELECT email, email_verified FROM admin_users WHERE email = ?', 'nueva@example.com').first<any>();
    expect(row).toEqual({ email: 'nueva@example.com', email_verified: 1 });
    const again = await call('/admin/users', { cookie: admin.cookie, json: { email: 'nueva@example.com', name: 'Nueva', role: 'EDITOR' } });
    expect(await errorCode(again)).toBe('EMAIL_TAKEN');
  });
});
