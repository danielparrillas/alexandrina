import { SINGLETON_ID } from '@repo/shared/db';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { schema, type Db } from '../db.ts';

/** No se repite la sincronización si la última fue hace menos de esto. */
const SYNC_INTERVAL_MS = 30_000;
const PER_PAGE = 25;
/** Tope de páginas por proyecto en una sincronización, para acotar CPU y subpeticiones. */
const MAX_PAGES_PER_PROJECT = 4;

export const BUILD_STATUSES = ['queued', 'building', 'success', 'failure', 'canceled', 'skipped'] as const;
export type BuildStatus = (typeof BUILD_STATUSES)[number];
const FINISHED: readonly BuildStatus[] = ['success', 'failure', 'canceled', 'skipped'];
/** Las que cuentan para el límite mensual. Las omitidas no cuentan. */
const COUNTED: BuildStatus[] = ['success', 'failure', 'canceled'];

type CfEnvelope<T> = {
  success: boolean;
  result: T;
  result_info?: { page: number; total_pages?: number };
};

type CfProject = { name: string };

type CfDeployment = {
  id: string;
  created_on: string;
  is_skipped?: boolean;
  deployment_trigger?: { type?: string };
  latest_stage?: { name?: string; status?: string };
};

class CloudflareUnavailable extends Error {}

function toStatus(deployment: CfDeployment): BuildStatus {
  if (deployment.is_skipped) return 'skipped';
  const stage = deployment.latest_stage;
  switch (stage?.status) {
    case 'success':
      return stage.name === 'deploy' ? 'success' : 'building';
    case 'failure':
      return 'failure';
    case 'canceled':
      return 'canceled';
    case 'skipped':
      return 'skipped';
    default:
      return stage?.name === 'queued' ? 'queued' : 'building';
  }
}

async function cfGet<T>(env: Env, path: string): Promise<CfEnvelope<T>> {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}${path}`, {
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` },
  });
  if (!response.ok) throw new CloudflareUnavailable(`Cloudflare API ${response.status}`);
  const body = (await response.json()) as CfEnvelope<T>;
  if (!body.success) throw new CloudflareUnavailable('Cloudflare API error');
  return body;
}

function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Recorre todos los proyectos de Pages de la cuenta y guarda sus compilaciones.
 * Es incremental: lee desde lo más reciente y se detiene al llegar a una ya
 * guardada y terminada, o anterior al mes en curso.
 */
export async function syncPagesBuilds(env: Env, db: Db, now = new Date()): Promise<void> {
  const monthStart = monthStartUtc(now);
  const projects: CfProject[] = [];
  for (let page = 1; page <= 10; page++) {
    const body = await cfGet<CfProject[]>(env, `/pages/projects?page=${page}&per_page=${PER_PAGE}`);
    projects.push(...body.result);
    if (body.result.length < PER_PAGE || page >= (body.result_info?.total_pages ?? page)) break;
  }

  for (const project of projects) {
    for (let page = 1; page <= MAX_PAGES_PER_PROJECT; page++) {
      const body = await cfGet<CfDeployment[]>(
        env,
        `/pages/projects/${encodeURIComponent(project.name)}/deployments?page=${page}&per_page=${PER_PAGE}`,
      );
      const deployments = body.result;
      if (deployments.length === 0) break;

      const stored = await db
        .select({ id: schema.pagesBuilds.id, status: schema.pagesBuilds.status })
        .from(schema.pagesBuilds)
        .where(inArray(schema.pagesBuilds.id, deployments.map((d) => d.id)));
      const storedStatus = new Map(stored.map((row) => [row.id, row.status]));

      let reachedKnown = false;
      for (const deployment of deployments) {
        const createdAt = new Date(deployment.created_on);
        const known = storedStatus.get(deployment.id);
        if ((known && (FINISHED as readonly string[]).includes(known)) || createdAt < monthStart) {
          reachedKnown = true;
          break;
        }
        const values = {
          id: deployment.id,
          projectName: project.name,
          trigger: deployment.deployment_trigger?.type ?? 'unknown',
          status: toStatus(deployment),
          isSkipped: deployment.is_skipped === true || toStatus(deployment) === 'skipped',
          createdAt,
        };
        await db
          .insert(schema.pagesBuilds)
          .values(values)
          .onConflictDoUpdate({
            target: schema.pagesBuilds.id,
            set: { status: values.status, isSkipped: values.isSkipped, trigger: values.trigger },
          });
      }
      if (reachedKnown || deployments.length < PER_PAGE) break;
    }
  }

  await db
    .insert(schema.siteState)
    .values({ id: SINGLETON_ID, buildsSyncedAt: now })
    .onConflictDoUpdate({ target: schema.siteState.id, set: { buildsSyncedAt: now } });
}

/**
 * Contador del mes calendario en UTC. Es una estimación: el límite es de toda
 * la cuenta y Cloudflare no documenta la hora exacta en que reinicia el conteo.
 * Si la API de Cloudflare falla o falta el token, `available` es false (no impide publicar).
 */
export async function getBuildsSummary(env: Env, db: Db, now = new Date()) {
  const limit = Number.parseInt(env.PAGES_BUILD_LIMIT ?? '', 10) || 500;
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    return { available: false as const, limit };
  }

  const [state] = await db
    .select({ syncedAt: schema.siteState.buildsSyncedAt })
    .from(schema.siteState)
    .where(eq(schema.siteState.id, SINGLETON_ID))
    .limit(1);
  let syncedAt = state?.syncedAt ?? null;

  if (!syncedAt || now.getTime() - syncedAt.getTime() >= SYNC_INTERVAL_MS) {
    try {
      await syncPagesBuilds(env, db, now);
      syncedAt = now;
    } catch {
      return { available: false as const, limit };
    }
  }

  const b = schema.pagesBuilds;
  const counted = await db
    .select({ id: b.id })
    .from(b)
    .where(and(gte(b.createdAt, monthStartUtc(now)), eq(b.isSkipped, false), inArray(b.status, COUNTED)));
  const used = counted.length;

  // La compilación del sitio es la que dispara el deploy hook.
  const [lastSiteBuild] = await db
    .select({ id: b.id, status: b.status, createdAt: b.createdAt })
    .from(b)
    .where(eq(b.trigger, 'deploy_hook'))
    .orderBy(desc(b.createdAt))
    .limit(1);

  return {
    available: true as const,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    syncedAt,
    lastSiteBuild: lastSiteBuild ?? null,
  };
}
