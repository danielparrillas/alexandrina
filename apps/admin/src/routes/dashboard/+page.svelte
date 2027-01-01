<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { isLocale } from '@repo/shared/locales';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import PublishBar from '#lib/components/PublishBar.svelte';
  import { errorText } from '#lib/errors.ts';
  import { formatDate, i18n, localeName } from '#lib/i18n.svelte.ts';
  import { postTitle } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';

  type PostList = InferResponseType<typeof api.admin.posts.$get, 200>;

  let posts = $state<PostList['items']>([]);
  let error = $state('');

  $effect(() => {
    unwrap(api.admin.posts.$get({ query: { pageSize: '8' } }))
      .then((result) => (posts = result.items))
      .catch((e) => (error = errorText(e)));
    site.refreshStatus();
  });

  const status = $derived(site.status);
</script>

<div class="row top">
  <h1 class="grow">{i18n.t.dashboard.welcome(session.user?.name ?? '')}</h1>
  <PublishBar />
</div>

{#if status}
  <section class="card">
    <h2>{status.hasPendingChanges ? i18n.t.publish.pending : i18n.t.publish.upToDate}</h2>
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
      <ul>
        {#each status.changedPosts as post (`${post.postId}-${post.locale}`)}
          <li>
            <a href="/posts/{post.postId}">{post.title}</a>
            <span class="muted">· {isLocale(post.locale) ? localeName(post.locale) : post.locale}</span>
            <span class="badge {post.status}">{i18n.t.status[post.status]}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<section class="card">
  <div class="row head">
    <h2 class="grow">{i18n.t.dashboard.recentPosts}</h2>
    <a class="btn primary" href="/posts/new"><Plus size={16} /> {i18n.t.dashboard.newPost}</a>
  </div>
  {#if error}<div class="alert error">{error}</div>{/if}
  {#if posts.length === 0}
    <p class="muted">{i18n.t.dashboard.noPosts}</p>
  {:else}
    <ul class="recent">
      {#each posts as post (post.id)}
        <li>
          <a href="/posts/{post.id}">{postTitle(post.translations, i18n.locale) || i18n.t.posts.untitled}</a>
          <span class="muted">{formatDate(post.updatedAt)}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .top {
    margin-bottom: 1rem;
  }
  .top h1 {
    margin: 0;
  }
  h3 {
    font-size: 0.95rem;
    margin: 0.5rem 0 0.25rem;
  }
  .head h2 {
    margin: 0;
  }
  .recent {
    list-style: none;
    padding: 0;
    margin: 0.75rem 0 0;
  }
  .recent li {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--border);
  }
</style>
