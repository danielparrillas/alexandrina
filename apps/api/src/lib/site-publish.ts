import { SINGLETON_ID } from '@repo/shared/db';
import { and, desc, eq, gt, isNotNull, or } from 'drizzle-orm';
import { schema, type Db } from '../db.ts';
import type { SessionUser } from '../types.ts';
import { apiError } from './errors.ts';
import { getBuildsSummary } from './pages-builds.ts';

/** Segundos mínimos entre dos peticiones de publicación. */
const PUBLISH_COOLDOWN_MS = 60_000;

/**
 * Marca que el sitio tiene cambios sin publicar. Se llama cuando una traducción
 * se publica o despublica, cuando se edita o elimina una publicada, o cuando
 * cambia una sección o la configuración. Los borradores no cuentan.
 */
export function markSiteChanged(db: Db) {
  const now = new Date();
  return db
    .insert(schema.siteState)
    .values({ id: SINGLETON_ID, lastChangedAt: now })
    .onConflictDoUpdate({ target: schema.siteState.id, set: { lastChangedAt: now } });
}

async function loadState(db: Db) {
  const [state] = await db
    .select()
    .from(schema.siteState)
    .where(eq(schema.siteState.id, SINGLETON_ID))
    .limit(1);
  return state;
}

/** Estado de publicación: cuándo y quién publicó, y qué cambió desde entonces. */
export async function getSiteStatus(db: Db) {
  const state = await loadState(db);
  const lastPublishedAt = state?.lastPublishedAt ?? null;
  const lastChangedAt = state?.lastChangedAt ?? null;

  let publishedBy: { id: string; name: string } | null = null;
  if (state?.lastPublishedBy) {
    const [user] = await db
      .select({ id: schema.adminUsers.id, name: schema.adminUsers.name })
      .from(schema.adminUsers)
      .where(eq(schema.adminUsers.id, state.lastPublishedBy))
      .limit(1);
    publishedBy = user ?? null;
  }

  // Traducciones publicadas (o que lo estuvieron) modificadas desde la última publicación.
  const t = schema.postTranslations;
  const changed = await db
    .select({ postId: t.postId, locale: t.locale, title: t.title, status: t.status, updatedAt: t.updatedAt })
    .from(t)
    .where(
      and(
        or(eq(t.status, 'PUBLISHED'), isNotNull(t.publishedAt)),
        lastPublishedAt ? gt(t.updatedAt, lastPublishedAt) : undefined,
      ),
    )
    .orderBy(desc(t.updatedAt))
    .limit(200);

  const hasPendingChanges =
    lastChangedAt !== null && (lastPublishedAt === null || lastChangedAt > lastPublishedAt);

  return {
    lastPublishedAt,
    lastChangedAt,
    publishedBy,
    hasPendingChanges,
    changedPosts: hasPendingChanges ? changed : [],
  };
}

/**
 * Pide a Cloudflare compilar el sitio con el deploy hook y espera la respuesta.
 * Guardar contenido nunca compila: solo esta acción, que hace un ADMIN.
 * La URL del hook es una credencial: no se registra ni se devuelve.
 */
export async function publishSite(env: Env, db: Db, user: SessionUser, force: boolean) {
  const hookUrl = env.CLOUDFLARE_DEPLOY_HOOK_URL?.trim();
  if (!hookUrl) {
    apiError(503, 'PUBLISH_NOT_CONFIGURED', 'CLOUDFLARE_DEPLOY_HOOK_URL is not set');
  }

  const startedAt = new Date();
  const state = await loadState(db);
  if (state?.lastPublishedAt && startedAt.getTime() - state.lastPublishedAt.getTime() < PUBLISH_COOLDOWN_MS) {
    apiError(429, 'PUBLISH_TOO_SOON', 'Wait 60 seconds between publish requests');
  }

  const builds = await getBuildsSummary(env, db);
  if (builds.available && builds.remaining <= 0 && !force) {
    apiError(409, 'BUILD_LIMIT_REACHED', 'Monthly build limit reached', { used: builds.used, limit: builds.limit });
  }

  let ok = false;
  try {
    const response = await fetch(hookUrl, { method: 'POST' });
    ok = response.ok;
    // Se descarta el cuerpo; no se registra la URL.
    await response.body?.cancel();
  } catch {
    ok = false;
  }
  if (!ok) apiError(502, 'PUBLISH_FAILED', 'Cloudflare did not accept the deploy hook request');

  await db
    .insert(schema.siteState)
    .values({ id: SINGLETON_ID, lastPublishedAt: startedAt, lastPublishedBy: user.id })
    .onConflictDoUpdate({
      target: schema.siteState.id,
      set: { lastPublishedAt: startedAt, lastPublishedBy: user.id },
    });

  return { requestedAt: startedAt };
}
