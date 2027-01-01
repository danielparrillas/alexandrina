<script lang="ts">
  import type { Locale } from '@repo/shared/locales';
  import type { Snippet } from 'svelte';
  import { localeName } from '#lib/i18n.svelte.ts';

  let {
    locales,
    active = $bindable(),
    badge,
  }: { locales: readonly Locale[]; active: Locale; badge?: Snippet<[Locale]> } = $props();
</script>

<!-- Una pestaña por idioma activo del sitio. -->
<div class="tabs" role="tablist">
  {#each locales as locale (locale)}
    <button
      type="button"
      role="tab"
      aria-selected={active === locale}
      class={{ active: active === locale }}
      onclick={() => (active = locale)}
    >
      {localeName(locale)}
      {#if badge}{@render badge(locale)}{/if}
    </button>
  {/each}
</div>

<style>
  .tabs {
    display: flex;
    gap: 0.25rem;
    border-bottom: 1px solid var(--border);
    margin-bottom: 1rem;
    flex-wrap: wrap;
  }
  /* Pestañas subrayadas: la activa con el color principal. */
  button {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    padding: 0.55rem 0.85rem;
    cursor: pointer;
    margin-bottom: -1px;
    color: var(--muted);
    font-weight: 500;
    transition:
      color 0.12s ease,
      border-color 0.12s ease;
  }
  button:hover {
    color: var(--text);
    border-bottom-color: var(--border-strong);
  }
  button.active {
    color: var(--text);
    border-bottom-color: var(--primary);
    font-weight: 600;
  }
</style>
