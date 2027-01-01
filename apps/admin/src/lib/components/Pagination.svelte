<script lang="ts">
  import { i18n } from '#lib/i18n.svelte.ts';

  let { page = $bindable(1), pageSize, total }: { page?: number; pageSize: number; total: number } = $props();
  const pages = $derived(Math.max(1, Math.ceil(total / pageSize)));
  const from = $derived(Math.min(total, (page - 1) * pageSize + 1));
  const to = $derived(Math.min(total, page * pageSize));
</script>

<!-- El rango se ve siempre; los botones, solo si hay más de una página. -->
{#if total > 0}
  <nav class="pagination">
    <span class="muted">{i18n.t.app.range(from, to, total)}</span>
    {#if pages > 1}
      <span class="row controls">
        <button type="button" class="btn small" disabled={page <= 1} onclick={() => page--}>{i18n.t.app.previous}</button>
        <span class="muted">{i18n.t.app.page(page, pages)}</span>
        <button type="button" class="btn small" disabled={page >= pages} onclick={() => page++}>{i18n.t.app.next}</button>
      </span>
    {/if}
  </nav>
{/if}

<style>
  .pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 0.75rem;
    font-size: 0.85rem;
  }
</style>
