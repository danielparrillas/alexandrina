import { SINGLETON_ID } from '@repo/shared/db';
import { env } from 'cloudflare:test';
import app from '../src/index.ts';

export const ADMIN_ORIGIN = env.ADMIN_ORIGIN;

const TABLES = [
  'admin_sessions',
  'admin_accounts',
  'admin_verifications',
  'admin_rate_limits',
  'post_translations',
  'posts',
  'section_translations',
  'sections',
  'media',
  'pages_builds',
  'site_state',
  'site_settings',
  'admin_users',
];

export async function resetDatabase() {
  await env.DB.batch(TABLES.map((table) => env.DB.prepare(`DELETE FROM ${table}`)));
  const objects = await env.MEDIA_BUCKET.list();
  if (objects.objects.length > 0) await env.MEDIA_BUCKET.delete(objects.objects.map((object) => object.key));
}

export function sql(query: string, ...params: unknown[]) {
  return env.DB.prepare(query).bind(...params);
}

type Role = 'ADMIN' | 'EDITOR';

export async function createUser(options: { email?: string; role?: Role; isActive?: boolean; name?: string } = {}) {
  const id = crypto.randomUUID();
  const email = options.email ?? `${id.slice(0, 8)}@example.com`;
  await sql(
    'INSERT INTO admin_users (id, name, email, email_verified, role, is_active) VALUES (?, ?, ?, 1, ?, ?)',
    id,
    options.name ?? 'Persona de prueba',
    email,
    options.role ?? 'EDITOR',
    options.isActive === false ? 0 : 1,
  ).run();
  return { id, email };
}

async function sign(value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.ADMIN_AUTH_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return encodeURIComponent(`${value}.${btoa(String.fromCharCode(...new Uint8Array(signature)))}`);
}

/** Crea una sesión en D1 y devuelve la cookie firmada, como la emitiría Better Auth. */
export async function sessionCookie(userId: string) {
  const token = crypto.randomUUID().replaceAll('-', '');
  const now = Date.now();
  await sql(
    'INSERT INTO admin_sessions (id, token, user_id, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    crypto.randomUUID(),
    token,
    userId,
    now + 86_400_000,
    now,
    now,
  ).run();
  return `cms-admin.session_token=${await sign(token)}`;
}

export async function loginAs(role: Role = 'ADMIN') {
  const user = await createUser({ role });
  return { ...user, cookie: await sessionCookie(user.id) };
}

type RequestOptions = {
  method?: string;
  cookie?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  origin?: string | null;
};

/** Petición al Worker en el mismo isolate, para que los `vi.spyOn(fetch)` apliquen. */
export function call(path: string, options: RequestOptions = {}) {
  const method = options.method ?? (options.json !== undefined ? 'POST' : 'GET');
  const headers = new Headers(options.headers);
  if (options.cookie) headers.set('Cookie', options.cookie);
  const origin = options.origin === undefined ? (method === 'GET' ? null : ADMIN_ORIGIN) : options.origin;
  if (origin) headers.set('Origin', origin);
  let body = options.body;
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.json);
  }
  return app.request(`http://localhost:8787${path}`, { method, headers, body }, env);
}

export async function json<T = any>(response: Response | Promise<Response>): Promise<T> {
  return (await (await response).json()) as T;
}

/** Sección con traducciones en los idiomas activos por defecto (es y en). */
export async function createSection(cookie: string, key = 'general') {
  const response = await call('/admin/sections', {
    cookie,
    json: {
      key,
      icon: 'folder',
      sortOrder: 0,
      translations: {
        es: { slug: `${key}-es`, name: `Sección ${key}`, description: 'Descripción' },
        en: { slug: `${key}-en`, name: `Section ${key}`, description: 'Description' },
      },
    },
  });
  if (response.status !== 201) throw new Error(`createSection: ${response.status} ${await response.text()}`);
  return (await response.json<{ id: string }>()).id;
}

export async function createPost(
  cookie: string,
  sectionId: string,
  translations: Record<string, { slug: string; title?: string; status?: 'DRAFT' | 'PUBLISHED'; content?: string }>,
  coverImage: string | null = null,
) {
  const response = await call('/admin/posts', {
    cookie,
    json: {
      sectionId,
      coverImage,
      translations: Object.fromEntries(
        Object.entries(translations).map(([locale, t]) => [
          locale,
          { slug: t.slug, title: t.title ?? t.slug, excerpt: '', content: t.content ?? '', status: t.status ?? 'DRAFT' },
        ]),
      ),
    },
  });
  if (response.status !== 201) throw new Error(`createPost: ${response.status} ${await response.text()}`);
  return response.json<any>();
}

export async function siteState() {
  return sql('SELECT * FROM site_state WHERE id = ?', SINGLETON_ID).first<any>();
}

export async function errorCode(response: Response | Promise<Response>) {
  const body = await json<{ error?: { code?: string } }>(response);
  return body.error?.code;
}
