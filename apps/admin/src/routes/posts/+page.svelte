<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { isLocale, type Locale } from '@repo/shared/locales';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import Pagination from '#lib/components/Pagination.svelte';
  import { errorText } from '#lib/errors.ts';
  import { formatDate, i18n, localeName } from '#lib/i18n.svelte.ts';
  import { postTitle } from '#lib/posts.ts';
  import { localized, site } from '#lib/site.svelte.ts';

  type PostList = InferResponseType<typeof api.admin.posts.$get, 200>;
  type SectionList = InferResponseType<typeof api.admin.sections.$get, 200>;

  const PAGE_SIZE = 20;
  let result = $state<PostList | null>(null);
  let sections = $state<SectionList['items']>([]);
  let page = $state(1);
  let q = $state('');
  let missing = $state<Locale | ''>('');
  let sectionId = $state('');
  let error = $state('');

  const locales = $derived(site.settings?.enabledLocales ?? []);
  const defaultLocale = $derived(site.settings?.defaultLocale ?? 'es');

  async function load() {
    try {
      result = await unwrap(
        api.admin.posts.$get({
          query: {
            page: String(page),
            pageSize: String(PAGE_SIZE),
            ...(missing ? { missing } : {}),
            ...(sectionId ? { sectionId } : {}),
            ...(q.trim() ? { q: q.trim() } : {}),
          },
        }),
      );
      error = '';
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    unwrap(api.admin.sections.$get())
      .then((r) => (sections = r.items))
      .catch(() => undefined);
  });

  $effect(() => {
    void page;
    void missing;
    void sectionId;
    load();
  });

  function sectionName(id: string): string {
    const section = sections.find((s) => s.id === id);
    if (!section) return '';
    const translations = Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name]));
    return localized(translations, defaultLocale);
  }
</script>

<div class="row head">
  <h1 class="grow">{i18n.t.posts.title}</h1>
  <a class="btn primary" href="/posts/new"><Plus size={16} /> {i18n.t.posts.new}</a>
</div>

<form
  class="row filters"
  onsubmit={(event) => {
    event.preventDefault();
    page = 1;
    load();
  }}
>
  <input type="search" class="grow" bind:value={q} placeholder={i18n.t.app.search} aria-label={i18n.t.app.search} />
  <label class="inline">
    {i18n.t.posts.filterSection}
    <select bind:value={sectionId} onchange={() => (page = 1)}>
      <option value="">{i18n.t.app.all}</option>
      {#each sections as section (section.id)}<option value={section.id}>{sectionName(section.id)}</option>{/each}
    </select>
  </label>
  {#if locales.length > 1}
    <label class="inline">
      {i18n.t.posts.filterMissing}
      <select
        value={missing}
        onchange={(event) => {
          const value = event.currentTarget.value;
          missing = isLocale(value) ? value : '';
          page = 1;
        }}
      >
        <option value="">{i18n.t.app.none}</option>
        {#each locales as locale (locale)}<option value={locale}>{localeName(locale)}</option>{/each}
      </select>
    </label>
  {/if}
  <button class="btn" type="submit">{i18n.t.app.search}</button>
</form>

{#if error}<div class="alert error" role="alert">{error}</div>{/if}

{#if result}
  {#if result.items.length === 0}
    <p class="muted">{i18n.t.posts.empty}</p>
  {:else}
    <div class="table">
      <table class="stack">
        <thead>
          <tr>
            <th>{i18n.t.posts.columns.title}</th>
            <th>{i18n.t.posts.columns.section}</th>
            <th>{i18n.t.posts.columns.languages}</th>
            <th>{i18n.t.posts.columns.updated}</th>
          </tr>
        </thead>
        <tbody>
          {#each result.items as post (post.id)}
            <tr>
              <td>
                <a class="title" href="/posts/{post.id}">{postTitle(post.translations, i18n.locale) || i18n.t.posts.untitled}</a>
              </td>
              <td class="muted lead section">{sectionName(post.sectionId)}</td>
              <td class="languages">
                <!-- El flex va dentro: en la celda rompería el borde de la fila. -->
                <span class="langs">
                  {#each locales as locale (locale)}
                    <span class="badge {post.translations[locale]?.status ?? ''}" title={localeName(locale)}>
                      {locale.toUpperCase()} · {i18n.t.status[post.translations[locale]?.status ?? 'none']}
                    </span>
                  {/each}
                </span>
              </td>
              <td class="muted date lead">{formatDate(post.updatedAt)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <Pagination bind:page pageSize={PAGE_SIZE} total={result.total} />
  {/if}
{/if}

<style>
  .head h1 {
    margin: 0;
  }
  .head {
    margin-bottom: 1rem;
  }
  .filters {
    margin-bottom: 1rem;
  }
  .inline {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    font-weight: 400;
    white-space: nowrap;
  }
  .inline select {
    width: auto;
  }
  /* Sin ancho mínimo, el buscador se encoge hasta desaparecer al lado de los filtros. */
  .filters input {
    min-width: 12rem;
  }
  /* Móvil: el buscador y su botón en una línea, y los dos filtros lado a lado
     con la etiqueta encima. */
  @media (max-width: 640px) {
    .filters {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 0.5rem;
    }
    .filters input {
      grid-column: 1 / 3;
      min-width: 0;
    }
    .filters .inline {
      flex-direction: column;
      align-items: stretch;
      gap: 0.15rem;
      min-width: 0;
      font-size: 0.8rem;
      color: var(--muted);
      white-space: normal;
    }
    .filters .inline select {
      width: 100%;
      color: var(--text);
    }
    .filters .inline + .inline {
      grid-column: 2 / 4;
    }
    .filters .inline:only-of-type {
      grid-column: 1 / -1;
    }
    .filters .btn {
      grid-row: 1;
      grid-column: 3;
      justify-content: center;
    }
    /* Tarjeta de tres líneas: título; sección · fecha; idiomas. */
    table.stack td.section,
    table.stack td.date {
      flex: 0 1 auto;
      font-weight: 400;
      font-size: 0.85rem;
    }
    table.stack td.date::before {
      content: '·';
    }
    table.stack td.languages {
      order: 1;
    }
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
  .date {
    white-space: nowrap;
  }
  .langs {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
</style>
