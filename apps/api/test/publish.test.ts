import { env } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import { call, createPost, createSection, errorCode, json, loginAs, siteState, sql } from './helpers.ts';

type Deployment = { id: string; created_on: string; is_skipped?: boolean; trigger?: string; stage?: [string, string] };

/**
 * Simula el deploy hook y la API de Cloudflare. `projects` asocia cada proyecto
 * de Pages con sus compilaciones. Devuelve los contadores de llamadas.
 */
function mockCloudflare(options: { projects?: Record<string, Deployment[]>; apiFails?: boolean } = {}) {
  const calls = { hook: 0, api: 0 };
  const projects = options.projects ?? {};
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(new Request(input, init).url);
    if (url.href === env.CLOUDFLARE_DEPLOY_HOOK_URL) {
      calls.hook++;
      return Response.json({ success: true, result: { id: 'hook-build' } });
    }
    if (url.hostname === 'api.cloudflare.com') {
      calls.api++;
      if (options.apiFails) return new Response('error', { status: 500 });
      const match = url.pathname.match(/\/pages\/projects\/([^/]+)\/deployments$/);
      if (url.pathname.endsWith('/pages/projects')) {
        return Response.json({ success: true, result: Object.keys(projects).map((name) => ({ name })), result_info: { page: 1, total_pages: 1 } });
      }
      if (match) {
        const list = projects[decodeURIComponent(match[1] ?? '')] ?? [];
        const page = Number(url.searchParams.get('page') ?? '1');
        const perPage = Number(url.searchParams.get('per_page') ?? '25');
        return Response.json({
          success: true,
          result: list.slice((page - 1) * perPage, page * perPage).map((d) => ({
            id: d.id,
            created_on: d.created_on,
            is_skipped: d.is_skipped ?? false,
            deployment_trigger: { type: d.trigger ?? 'github:push' },
            latest_stage: { name: d.stage?.[0] ?? 'deploy', status: d.stage?.[1] ?? 'success' },
          })),
        });
      }
    }
    throw new Error(`fetch inesperado: ${url.href}`);
  });
  return calls;
}

const now = new Date();
const thisMonth = (day: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day, 12)).toISOString();
const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)).toISOString();

describe('publicación', () => {
  it('guardar o marcar un post como PUBLISHED no llama al deploy hook; publicar lo llama una vez', async () => {
    const calls = mockCloudflare();
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    const post = await createPost(cookie, sectionId, { es: { slug: 'uno' } });
    const save = await call(`/admin/posts/${post.id}/translations/es`, {
      method: 'PUT',
      cookie,
      json: { slug: 'uno', title: 'Uno', excerpt: '', content: 'Texto', status: 'PUBLISHED' },
    });
    expect(save.status).toBe(200);
    expect(calls.hook).toBe(0);
    expect((await json(call('/admin/site/status', { cookie }))).hasPendingChanges).toBe(true);

    const publish = await call('/admin/site/publish', { cookie, json: {} });
    expect(publish.status).toBe(200);
    expect(calls.hook).toBe(1);
    const status = await json(call('/admin/site/status', { cookie }));
    expect(status.hasPendingChanges).toBe(false);
    expect(status.publishedBy?.id).toBeTypeOf('string');
  });

  it('un EDITOR recibe 403 al publicar', async () => {
    const calls = mockCloudflare();
    const { cookie } = await loginAs('EDITOR');
    expect((await call('/admin/site/publish', { cookie, json: {} })).status).toBe(403);
    expect(calls.hook).toBe(0);
  });

  it('los borradores no marcan cambios pendientes', async () => {
    mockCloudflare();
    const { cookie } = await loginAs('ADMIN');
    const sectionId = await createSection(cookie);
    await sql('UPDATE site_state SET last_changed_at = NULL').run();
    await createPost(cookie, sectionId, { es: { slug: 'borrador' } });
    expect((await siteState())?.last_changed_at).toBeNull();
  });

  it('espera 60 segundos entre publicaciones', async () => {
    mockCloudflare();
    const { cookie } = await loginAs('ADMIN');
    expect((await call('/admin/site/publish', { cookie, json: {} })).status).toBe(200);
    expect(await errorCode(call('/admin/site/publish', { cookie, json: {} }))).toBe('PUBLISH_TOO_SOON');
  });

  it('si la API de Cloudflare falla, se puede publicar igual', async () => {
    const calls = mockCloudflare({ apiFails: true });
    const { cookie } = await loginAs('ADMIN');
    expect(await json(call('/admin/site/builds', { cookie }))).toMatchObject({ available: false });
    expect((await call('/admin/site/publish', { cookie, json: {} })).status).toBe(200);
    expect(calls.hook).toBe(1);
  });

  it('sin deploy hook responde 503 y no publica', async () => {
    mockCloudflare();
    const { cookie } = await loginAs('ADMIN');
    const original = env.CLOUDFLARE_DEPLOY_HOOK_URL;
    Object.assign(env, { CLOUDFLARE_DEPLOY_HOOK_URL: '' });
    try {
      const response = await call('/admin/site/publish', { cookie, json: {} });
      expect(response.status).toBe(503);
      expect(await errorCode(response)).toBe('PUBLISH_NOT_CONFIGURED');
    } finally {
      Object.assign(env, { CLOUDFLARE_DEPLOY_HOOK_URL: original });
    }
  });
});

describe('contador de compilaciones', () => {
  const projects: Record<string, Deployment[]> = {
    sitio: [
      { id: 's3', created_on: thisMonth(3), trigger: 'deploy_hook' },
      { id: 's2', created_on: thisMonth(2), is_skipped: true, stage: ['build', 'skipped'] },
      { id: 's1', created_on: thisMonth(1), stage: ['build', 'failure'] },
      { id: 's0', created_on: lastMonth },
    ],
    panel: [
      { id: 'p2', created_on: thisMonth(2) },
      { id: 'p1', created_on: thisMonth(1) },
    ],
  };

  it('suma los proyectos de la cuenta, excluye las omitidas y no duplica al sincronizar dos veces', async () => {
    mockCloudflare({ projects });
    const { cookie } = await loginAs('ADMIN');
    const first = await json(call('/admin/site/builds', { cookie }));
    expect(first).toMatchObject({ available: true, used: 4, limit: 500, remaining: 496 });
    expect(first.lastSiteBuild?.id).toBe('s3');

    // Forzar otra sincronización (ignora la espera de 30 s).
    await sql('UPDATE site_state SET builds_synced_at = 0').run();
    const second = await json(call('/admin/site/builds', { cookie }));
    expect(second.used).toBe(4);
    expect(await sql('SELECT count(*) AS n FROM pages_builds').first('n')).toBe(5);
  });

  it('con el límite alcanzado pide confirmación (force)', async () => {
    const calls = mockCloudflare({ projects });
    const { cookie } = await loginAs('ADMIN');
    Object.assign(env, { PAGES_BUILD_LIMIT: '4' });
    try {
      const blocked = await call('/admin/site/publish', { cookie, json: {} });
      expect(blocked.status).toBe(409);
      expect(await errorCode(blocked)).toBe('BUILD_LIMIT_REACHED');
      expect(calls.hook).toBe(0);
      expect((await call('/admin/site/publish', { cookie, json: { force: true } })).status).toBe(200);
      expect(calls.hook).toBe(1);
    } finally {
      Object.assign(env, { PAGES_BUILD_LIMIT: '500' });
    }
  });
});
