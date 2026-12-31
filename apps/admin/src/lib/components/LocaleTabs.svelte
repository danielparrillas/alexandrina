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
  button {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid transparent;
    border-bottom: none;
    background: none;
    padding: 0.5rem 0.85rem;
    border-radius: 6px 6px 0 0;
    cursor: pointer;
    margin-bottom: -1px;
  }
  button.active {
    background: var(--surface);
    border-color: var(--border);
    font-weight: 600;
  }
</style>
