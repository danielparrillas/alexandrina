<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import type { Locale } from '@repo/shared/locales';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import Dialog from '#lib/components/Dialog.svelte';
  import SectionIconView from '#lib/components/SectionIconView.svelte';
  import { errorText } from '#lib/errors.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { localized, site } from '#lib/site.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';

  type Section = InferResponseType<typeof api.admin.sections.$get, 200>['items'][number];

  let sections = $state<Section[]>([]);
  let error = $state('');
  let toDelete = $state<Section | null>(null);
  let confirmOpen = $state(false);

  const defaultLocale = $derived<Locale>(site.settings?.defaultLocale ?? 'es');

  async function load() {
    try {
      sections = (await unwrap(api.admin.sections.$get())).items;
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    if (session.isAdmin) load();
  });

  function name(section: Section): string {
    return localized(
      Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name])),
      defaultLocale,
    );
  }

  async function remove() {
    const section = toDelete;
    confirmOpen = false;
    if (!section) return;
    try {
      await unwrap(api.admin.sections[':id'].$delete({ param: { id: section.id } }));
      await load();
      await site.refreshStatus();
    } catch (e) {
      toast.error(errorText(e));
    }
  }
</script>

<div class="row head">
  <h1 class="grow">{i18n.t.sections.title}</h1>
  {#if session.isAdmin}
    <a class="btn primary" href="/sections/new"><Plus size={16} /> {i18n.t.sections.new}</a>
  {/if}
</div>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else}
  {#if error}<div class="alert error" role="alert">{error}</div>{/if}
  {#if sections.length === 0}
    <p class="muted">{i18n.t.sections.empty}</p>
  {:else}
    <div class="table">
      <table class="stack">
        <thead>
          <tr>
            <th>{i18n.t.sections.icon}</th>
            <th>{i18n.t.sections.name}</th>
            <th>{i18n.t.sections.key}</th>
            <th>{i18n.t.sections.order}</th>
            <th></th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each sections as section (section.id)}
            {@render row(section)}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/if}

{#snippet row(section: Section)}
  <tr>
    <td class="lead icon"><SectionIconView name={section.icon} /></td>
    <td class="lead name">{name(section)}</td>
    <td class="meta key" data-label={i18n.t.sections.key}><code>{section.key}</code></td>
    <td class="meta" data-label={i18n.t.sections.order}>{section.sortOrder}</td>
    <td class="muted meta">{i18n.t.sections.posts(section.postCount)}</td>
    <td class="actions">
      <a class="btn icon-only" href="/sections/{section.id}" title={i18n.t.app.edit} aria-label="{i18n.t.app.edit}: {name(section)}">
        <Pencil size={16} />
      </a>
      <button
        type="button"
        class="btn icon-only danger"
        title={i18n.t.app.delete}
        aria-label="{i18n.t.app.delete}: {name(section)}"
        onclick={() => {
          toDelete = section;
          confirmOpen = true;
        }}
      >
        <Trash2 size={16} />
      </button>
    </td>
  </tr>
{/snippet}

<Dialog bind:open={confirmOpen} title={i18n.t.app.delete}>
  <p>{toDelete ? i18n.t.sections.deleteConfirm(name(toDelete)) : ''}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (confirmOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={remove}>{i18n.t.app.delete}</button>
  {/snippet}
</Dialog>

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .actions {
    text-align: right;
    white-space: nowrap;
  }
  .actions .btn + .btn {
    margin-left: 0.35rem;
  }
  /* Móvil: tarjeta de dos líneas. Arriba icono, nombre y acciones; abajo clave,
     orden y número de posts. El `::after` de la fila es el salto de línea. */
  @media (max-width: 640px) {
    table.stack tr::after {
      content: '';
      order: 1;
      flex-basis: 100%;
      height: 0;
      margin-top: -0.3rem;
    }
    table.stack td.name {
      flex: 1 1 0;
    }
    table.stack td.actions {
      flex: 0 0 auto;
      margin-top: 0;
    }
    table.stack td.meta {
      order: 2;
      flex: 0 1 auto;
      font-size: 0.85rem;
    }
    table.stack td.meta[data-label]::before {
      flex: none;
    }
    table.stack td.key::before {
      content: none;
    }
  }
</style>
