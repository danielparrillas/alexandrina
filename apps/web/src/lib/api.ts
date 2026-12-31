import type { AppType } from '@repo/api/client';
import { API_URL } from 'astro:env/server';
import { hc, type InferResponseType } from 'hono/client';

/**
 * Cliente de la API. Solo se usa al compilar: el navegador del visitante nunca la llama.
 * Si la API no responde, la compilación falla con un mensaje claro: nunca se publica un sitio vacío.
 */
const baseUrl = API_URL.replace(/\/+$/, '');
const api = hc<AppType>(baseUrl);

export type PublicSettings = InferResponseType<typeof api.public.settings.$get, 200>;
export type PublicSection = InferResponseType<typeof api.public.sections.$get, 200>['items'][number];
export type PublicPost = InferResponseType<typeof api.public.posts.$get, 200>['items'][number];

async function request<T>(label: string, call: () => Promise<Response>): Promise<T> {
  let response: Response;
  try {
    response = await call();
  } catch (cause) {
    throw new Error(
      `No se pudo conectar con la API en ${baseUrl} (${label}). ` +
        'El sitio se compila con los datos de la API: comprueba que esté en marcha (pnpm api:dev) y que API_URL sea correcta.',
      { cause },
    );
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`La API respondió ${response.status} en ${label}: ${body.slice(0, 300)}`);
  }
  return (await response.json()) as T;
}

export function fetchSettings(): Promise<PublicSettings> {
  return request('GET /public/settings', () => api.public.settings.$get());
}

export async function fetchSections(locale: string): Promise<PublicSection[]> {
  const data = await request<{ items: PublicSection[] }>(`GET /public/sections?locale=${locale}`, () =>
    api.public.sections.$get({ query: { locale } }),
  );
  return data.items;
}

const PAGE_SIZE = 100;

/** Todos los posts publicados en un idioma, recorriendo las páginas de la API. */
export async function fetchAllPosts(locale: string): Promise<PublicPost[]> {
  const posts: PublicPost[] = [];
  for (let page = 1; ; page++) {
    const data = await request<{ total: number; items: PublicPost[] }>(
      `GET /public/posts?locale=${locale}&page=${page}`,
      () => api.public.posts.$get({ query: { locale, page: String(page), pageSize: String(PAGE_SIZE) } }),
    );
    posts.push(...data.items);
    if (data.items.length < PAGE_SIZE || posts.length >= data.total) return posts;
  }
}
