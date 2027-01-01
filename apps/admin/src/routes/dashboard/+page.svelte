<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Plus from '@lucide/svelte/icons/plus';
  import { isLocale } from '@repo/shared/locales';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import PublishBar from '#lib/components/PublishBar.svelte';
  import { errorText } from '#lib/errors.ts';
  import { formatDate, i18n, localeName } from '#lib/i18n.svelte.ts';
  import { groupChangedPosts, postTitle } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { localized, site } from '#lib/site.svelte.ts';

  type PostList = InferResponseType<typeof api.admin.posts.$get, 200>;
  type SectionList = InferResponseType<typeof api.admin.sections.$get, 200>;

  /** Posts con cambios que se listan antes de resumir el resto. */
  const CHANGED_LIMIT = 5;

  let posts = $state<PostList['items']>([]);
  let sections = $state<SectionList['items']>([]);
  let loaded = $state(false);
  let error = $state('');

  $effect(() => {
    unwrap(api.admin.posts.$get({ query: { pageSize: '8' } }))
      .then((result) => (posts = result.items))
      .catch((e) => (error = errorText(e)))
      .finally(() => (loaded = true));
    unwrap(api.admin.sections.$get())
      .then((result) => (sections = result.items))
      .catch(() => undefined);
    site.refreshStatus();
  });

  const status = $derived(site.status);
  const changed = $derived(status ? groupChangedPosts(status.changedPosts, i18n.locale) : []);
  const locales = $derived(site.settings?.enabledLocales ?? []);
  const defaultLocale = $derived(site.settings?.defaultLocale ?? 'es');

  function sectionName(id: string): string {
    const section = sections.find((s) => s.id === id);
    if (!section) return '';
    const names = Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name]));
    return localized(names, defaultLocale);
  }

  function languageName(locale: string): string {
    return isLocale(locale) ? localeName(locale) : locale;
  }
</script>

<div class="row top">
  <h1 class="grow">{i18n.t.dashboard.welcome(session.user?.name ?? '')}</h1>
  <PublishBar />
</div>

{#if status}
  <section class={["card status", { pending: status.hasPendingChanges }]}>
    <div class="status-head">
      <span class="status-icon">
        {#if status.hasPendingChanges}<CircleAlert size={20} />{:else}<CircleCheck size={20} />{/if}
      </span>
      <div>
        <h2>{status.hasPendingChanges ? i18n.t.publish.pending : i18n.t.publish.upToDate}</h2>
        <p class="muted small">
          {#if status.lastPublishedAt}
            {status.publishedBy
              ? i18n.t.publish.lastPublished(formatDate(status.lastPublishedAt), status.publishedBy.name)
              : i18n.t.publish.lastPublishedAnonymous(formatDate(status.lastPublishedAt))}
          {:else}
            {i18n.t.publish.neverPublished}
          {/if}
        </p>
      </div>
    </div>

    {#if changed.length > 0}
      <h3>{i18n.t.publish.changedPosts}</h3>
      <ul class="list">
        {#each changed.slice(0, CHANGED_LIMIT) as post (post.postId)}
          <li>
            <a class="title grow" href="/posts/{post.postId}">{post.title || i18n.t.posts.untitled}</a>
            <span class="langs">
              {#each post.translations as translation (translation.locale)}
                <span class="badge {translation.status}" title={languageName(translation.locale)}>
                  {translation.locale.toUpperCase()}<span class="status-text"> · {i18n.t.status[translation.status]}</span>
                </span>
              {/each}
            </span>
          </li>
        {/each}
      </ul>
      {#if changed.length > CHANGED_LIMIT}
        <p class="muted small more">{i18n.t.dashboard.morePosts(changed.length - CHANGED_LIMIT)}</p>
      {/if}
    {:else if status.hasPendingChanges}
      <p class="small">{i18n.t.publish.otherChanges}</p>
    {:else}
      <p class="muted small">{i18n.t.dashboard.upToDateHint}</p>
    {/if}
  </section>
{/if}

<section class="card">
  <div class="row head">
    <h2 class="grow">{i18n.t.dashboard.recentPosts}</h2>
    <a class="btn small" href="/posts">{i18n.t.dashboard.viewAll} <ArrowRight size={14} /></a>
    <a class="btn small primary" href="/posts/new"><Plus size={14} /> {i18n.t.dashboard.newPost}</a>
  </div>
  {#if error}<div class="alert error" role="alert">{error}</div>{/if}
  {#if loaded && posts.length === 0 && !error}
    <p class="muted">{i18n.t.dashboard.noPosts}</p>
  {:else}
    <ul class="list">
      {#each posts as post (post.id)}
        <li>
          <div class="grow main">
            <a class="title" href="/posts/{post.id}">{postTitle(post.translations, i18n.locale) || i18n.t.posts.untitled}</a>
            {#if sectionName(post.sectionId)}<span class="muted small">{sectionName(post.sectionId)}</span>{/if}
          </div>
          <span class="langs">
            {#each locales as locale (locale)}
              <span class="badge {post.translations[locale]?.status ?? ''}" title={localeName(locale)}>
                {locale.toUpperCase()}<span class="status-text"> · {i18n.t.status[post.translations[locale]?.status ?? 'none']}</span>
              </span>
            {/each}
          </span>
          <span class="muted small date">{formatDate(post.updatedAt)}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .top {
    margin-bottom: 1.25rem;
  }
  .top h1 {
    margin: 0;
  }
  .small {
    font-size: 0.85rem;
  }
  .status-head {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
  }
  .status-head h2 {
    margin: 0;
  }
  .status-head p {
    margin: 0.15rem 0 0;
  }
  .status-icon {
    display: flex;
    padding: 0.4rem;
    border-radius: 999px;
    color: var(--success);
    background: var(--success-bg);
  }
  .status.pending {
    border-color: var(--warning-border);
  }
  .status.pending .status-icon {
    color: var(--warning);
    background: var(--warning-bg);
  }
  .status > p {
    margin: 0.75rem 0 0;
  }
  h3 {
    font-size: 0.8rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
    margin: 1.25rem 0 0.25rem;
  }
  .head h2 {
    margin: 0;
  }
  .list {
    list-style: none;
    padding: 0;
    margin: 0.5rem 0 0;
  }
  .list li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    padding: 0.6rem 0;
    border-bottom: 1px solid var(--border);
  }
  .list li:last-child {
    border-bottom: none;
  }
  .main {
    display: flex;
    flex-direction: column;
    min-width: 12rem;
  }
  .title {
    font-weight: 500;
    color: var(--text);
    text-decoration: none;
  }
  .title:hover {
    color: var(--primary-text);
    text-decoration: underline;
  }
  .langs {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .date {
    white-space: nowrap;
    min-width: 9rem;
    text-align: right;
  }
  .more {
    margin: 0.5rem 0 0;
  }
  /* Móvil: las insignias solo con el idioma (el color indica el estado; el
     texto sigue ahí para lectores de pantalla) y al lado del título. En
     recientes, la fecha va bajo las insignias. */
  @media (max-width: 640px) {
    .status-text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
    .list li {
      flex-wrap: nowrap;
      gap: 0.75rem;
      padding: 0.5rem 0;
    }
    .list li > .title,
    .main {
      flex: 1 1 0;
      min-width: 0;
    }
    .langs {
      flex-wrap: nowrap;
    }
    .list li:has(.main) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.15rem 0.75rem;
    }
    .list li:has(.main) .main {
      grid-row: span 2;
    }
    .list li:has(.main) .langs {
      justify-content: flex-end;
    }
    .date {
      min-width: 0;
      font-size: 0.78rem;
    }
  }
</style>
