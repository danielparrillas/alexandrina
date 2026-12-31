<script lang="ts">
  import { isLocale } from '@repo/shared/locales';
  import { onDestroy } from 'svelte';
  import { api, ApiError, unwrap } from '#lib/api.ts';
  import { errorText } from '#lib/errors.ts';
  import { formatDate, i18n, localeName, monthName } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site, type BuildsSummary } from '#lib/site.svelte.ts';
  import Dialog from './Dialog.svelte';

  const POLL_MS = 15_000;
  const POLL_LIMIT_MS = 20 * 60_000;
  const FINISHED = ['success', 'failure', 'canceled', 'skipped'];

  let builds = $state<BuildsSummary | null>(null);
  let open = $state(false);
  let busy = $state(false);
  let error = $state('');
  /** Seguimiento de la compilación pedida. */
  let tracking = $state<{ requestedAt: number; status: string | null; unavailable: boolean } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const usage = $derived(builds?.available ? builds.used / builds.limit : 0);
  const level = $derived(usage >= 1 ? 'blocked' : usage >= 0.95 ? 'danger' : usage >= 0.8 ? 'warning' : 'normal');

  function daysLeftInMonth(now = new Date()): number {
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
    return Math.max(1, Math.ceil((end - now.getTime()) / 86_400_000));
  }

  async function loadBuilds() {
    try {
      builds = await unwrap(api.admin.site.builds.$get());
    } catch {
      builds = null;
    }
  }

  $effect(() => {
    if (session.isAdmin) loadBuilds();
  });

  function stopPolling() {
    if (timer) clearTimeout(timer);
    timer = undefined;
  }

  async function poll() {
    if (!tracking) return;
    await loadBuilds();
    const build = builds?.available ? builds.lastSiteBuild : null;
    // La compilación que pedimos es la del deploy hook creada después de la petición.
    const ours = build && new Date(build.createdAt).getTime() >= tracking.requestedAt - 60_000 ? build : null;
    tracking = { ...tracking, unavailable: !builds?.available, status: ours?.status ?? (builds?.available ? 'queued' : null) };
    const expired = Date.now() - tracking.requestedAt > POLL_LIMIT_MS;
    if (!builds?.available || expired || (ours && FINISHED.includes(ours.status))) {
      stopPolling();
      await site.refreshStatus();
      return;
    }
    timer = setTimeout(poll, POLL_MS);
  }

  async function publish(force: boolean) {
    busy = true;
    error = '';
    try {
      const result = await unwrap(api.admin.site.publish.$post({ json: { force } }));
      open = false;
      tracking = { requestedAt: new Date(result.requestedAt).getTime(), status: null, unavailable: false };
      await site.refreshStatus();
      stopPolling();
      timer = setTimeout(poll, POLL_MS);
      await poll();
    } catch (e) {
      error = errorText(e);
      if (e instanceof ApiError && e.code === 'BUILD_LIMIT_REACHED') await loadBuilds();
    } finally {
      busy = false;
    }
  }

  onDestroy(stopPolling);

  const status = $derived(site.status);
</script>

<div class="bar">
  {#if status}
    <span class="badge {status.hasPendingChanges ? 'warning' : 'success'}">
      {status.hasPendingChanges ? i18n.t.publish.pending : i18n.t.publish.upToDate}
    </span>
  {/if}

  {#if tracking}
    <span class="tracking" role="status">
      {#if tracking.unavailable || !tracking.status}
        {i18n.t.publish.requested}
      {:else}
        {i18n.t.publish.build[tracking.status as keyof typeof i18n.t.publish.build] ?? i18n.t.publish.requested}
      {/if}
    </span>
  {/if}

  {#if session.isAdmin}
    {#if builds?.available}
      <span class="counter {level}">
        {i18n.t.publish.counter(monthName(new Date()), builds.used, builds.limit)}
      </span>
    {/if}
    <button type="button" class="btn primary" onclick={() => ((open = true), (error = ''))}>{i18n.t.publish.button}</button>
  {/if}
</div>

<Dialog bind:open title={i18n.t.publish.dialogTitle}>
  <p>{i18n.t.publish.intro}</p>
  {#if status}
    <p class="muted">
      {#if status.lastPublishedAt}
        {status.publishedBy
          ? i18n.t.publish.lastPublished(formatDate(status.lastPublishedAt), status.publishedBy.name)
          : i18n.t.publish.lastPublishedAnonymous(formatDate(status.lastPublishedAt))}
      {:else}
        {i18n.t.publish.neverPublished}
      {/if}
    </p>
    {#if status.changedPosts.length > 0}
      <h3>{i18n.t.publish.changedPosts}</h3>
      <ul class="changed">
        {#each status.changedPosts as post (`${post.postId}-${post.locale}`)}
          <li>
            <a href="/posts/{post.postId}" onclick={() => (open = false)}>{post.title}</a>
            <span class="muted">· {isLocale(post.locale) ? localeName(post.locale) : post.locale}</span>
            <span class="badge {post.status}">{i18n.t.status[post.status]}</span>
          </li>
        {/each}
      </ul>
    {:else if status.hasPendingChanges}
      <p>{i18n.t.publish.otherChanges}</p>
    {:else}
      <p>{i18n.t.publish.noChanges}</p>
    {/if}
  {/if}

  {#if builds?.available}
    <p class="counter {level}">{i18n.t.publish.counter(monthName(new Date()), builds.used, builds.limit)}</p>
    {#if level === 'warning'}
      <div class="alert warning">{i18n.t.publish.counterWarning(builds.remaining, daysLeftInMonth())}</div>
    {:else if level === 'danger'}
      <div class="alert error">
        {i18n.t.publish.counterWarning(builds.remaining, daysLeftInMonth())}
        {i18n.t.publish.groupAdvice}
      </div>
    {:else if level === 'blocked'}
      <div class="alert error">{i18n.t.publish.limitReached}</div>
    {/if}
  {:else if builds}
    <p class="muted">{i18n.t.publish.counterUnavailable}</p>
  {/if}

  {#if error}<div class="alert error" role="alert">{error}</div>{/if}

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (open = false)}>{i18n.t.app.cancel}</button>
    {#if level === 'blocked'}
      <button type="button" class="btn" disabled={busy} onclick={() => publish(true)}>{i18n.t.publish.tryAnyway}</button>
      <button type="button" class="btn primary" disabled>{i18n.t.publish.confirm}</button>
    {:else}
      <button type="button" class="btn primary" disabled={busy} onclick={() => publish(false)}>{i18n.t.publish.confirm}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .counter {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .counter.warning {
    color: var(--warning);
    font-weight: 600;
  }
  .counter.danger,
  .counter.blocked {
    color: var(--danger);
    font-weight: 600;
  }
  .tracking {
    font-size: 0.85rem;
  }
  h3 {
    font-size: 0.95rem;
    margin: 0.75rem 0 0.25rem;
  }
  .changed {
    padding-left: 1.1rem;
    max-height: 220px;
    overflow: auto;
  }
</style>
