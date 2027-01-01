import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { call, createPost, createSection, errorCode, json, loginAs } from './helpers.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(120).fill(0)]);
const PDF = new TextEncoder().encode('%PDF-1.7\n%prueba\n'.padEnd(200, ' '));

/** ZIP mínimo sin compresión, con las entradas indicadas. */
function zip(names: string[]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: number[] = [];
  const central: number[] = [];
  const u16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
  const u32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
  for (const name of names) {
    const bytes = [...encoder.encode(name)];
    const data = [...encoder.encode('<x/>')];
    const offset = locals.length;
    locals.push(...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(data.length), ...u32(data.length), ...u16(bytes.length), ...u16(0), ...bytes, ...data);
    central.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(data.length), ...u32(data.length), ...u16(bytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...bytes);
  }
  const end = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(names.length), ...u16(names.length), ...u32(central.length), ...u32(locals.length), ...u16(0)];
  return new Uint8Array([...locals, ...central, ...end]);
}

function upload(cookie: string, name: string, bytes: Uint8Array, length = bytes.length) {
  return call(`/admin/media?name=${encodeURIComponent(name)}&type=application/octet-stream`, {
    method: 'POST',
    cookie,
    body: bytes,
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(length) },
  });
}

describe('subida de archivos', () => {
  it('acepta imágenes, PDF y documentos de Office válidos', async () => {
    const { cookie } = await loginAs('EDITOR');
    const image = await upload(cookie, 'foto.png', PNG);
    expect(image.status).toBe(201);
    const body = await json(image);
    expect(body.key).toMatch(/^[0-9a-f-]{36}\.png$/);
    const stored = await env.MEDIA_BUCKET.head(body.key);
    expect(stored?.httpMetadata?.cacheControl).toBe('public, max-age=31536000, immutable');

    const pdf = await json(upload(cookie, 'informe final.pdf', PDF));
    expect((await env.MEDIA_BUCKET.head(pdf.key))?.httpMetadata?.contentDisposition).toMatch(/^inline;/);

    const docx = await upload(cookie, 'acta.docx', zip(['[Content_Types].xml', 'word/document.xml']));
    expect(docx.status).toBe(201);
    expect((await env.MEDIA_BUCKET.head((await json(docx)).key))?.httpMetadata?.contentDisposition).toMatch(/^attachment;/);
  });

  it('rechaza un SVG', async () => {
    const { cookie } = await loginAs('EDITOR');
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(await errorCode(upload(cookie, 'logo.svg', svg))).toBe('MEDIA_TYPE_NOT_ALLOWED');
  });

  it('rechaza un documento con macros, aunque tenga extensión .docx', async () => {
    const { cookie } = await loginAs('EDITOR');
    const response = await upload(cookie, 'acta.docx', zip(['[Content_Types].xml', 'word/document.xml', 'word/vbaProject.bin']));
    expect(await errorCode(response)).toBe('MEDIA_SIGNATURE_MISMATCH');
    expect((await env.MEDIA_BUCKET.list()).objects).toHaveLength(0);
  });

  it('rechaza un archivo cuya firma no coincide con su extensión', async () => {
    const { cookie } = await loginAs('EDITOR');
    expect(await errorCode(upload(cookie, 'foto.jpg', PNG))).toBe('MEDIA_SIGNATURE_MISMATCH');
    expect(await errorCode(upload(cookie, 'hoja.xlsx', zip(['[Content_Types].xml', 'word/document.xml'])))).toBe('MEDIA_SIGNATURE_MISMATCH');
    expect((await env.MEDIA_BUCKET.list()).objects).toHaveLength(0);
  });

  it('rechaza uno que supera el límite', async () => {
    const { cookie } = await loginAs('EDITOR');
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    expect(await errorCode(upload(cookie, 'grande.png', big))).toBe('MEDIA_TOO_LARGE');
  });

  it('no se puede eliminar un archivo que un post está usando', async () => {
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    const cover = await json(upload(cookie, 'portada.png', PNG));
    const inline = await json(upload(cookie, 'anexo.pdf', PDF));
    const free = await json(upload(cookie, 'suelta.png', PNG));
    await createPost(cookie, sectionId, { en: { slug: 'con-archivos', content: `[Anexo](media:${inline.key})` } }, cover.key);

    expect(await errorCode(call(`/admin/media/${cover.id}`, { method: 'DELETE', cookie }))).toBe('MEDIA_IN_USE');
    expect(await errorCode(call(`/admin/media/${inline.id}`, { method: 'DELETE', cookie }))).toBe('MEDIA_IN_USE');
    expect((await call(`/admin/media/${free.id}`, { method: 'DELETE', cookie })).status).toBe(200);
    expect(await env.MEDIA_BUCKET.head(free.key)).toBeNull();
  });

  it('no se puede eliminar un archivo que usa la página «Acerca de»', async () => {
    const { cookie } = await loginAs('ADMIN');
    const image = await json(upload(cookie, 'equipo.png', PNG));
    const saved = await call('/admin/settings/about', { method: 'PUT', cookie, json: { about: { es: `![Equipo](media:${image.key})` } } });
    expect(saved.status).toBe(200);

    expect(await errorCode(call(`/admin/media/${image.id}`, { method: 'DELETE', cookie }))).toBe('MEDIA_IN_USE');
  });
});

describe('GET /media/:key', () => {
  it('sirve archivos en desarrollo y responde 404 con ENVIRONMENT=production', async () => {
    const { cookie } = await loginAs('EDITOR');
    const image = await json(upload(cookie, 'foto.png', PNG));
    expect((await call(`/media/${image.key}`)).status).toBe(200);

    Object.assign(env, { ENVIRONMENT: 'production' });
    try {
      expect((await call(`/media/${image.key}`)).status).toBe(404);
    } finally {
      Object.assign(env, { ENVIRONMENT: 'development' });
    }
  });
});
