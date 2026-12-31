<script lang="ts">
  import { i18n } from '#lib/i18n.svelte.ts';

  let { page = $bindable(1), pageSize, total }: { page?: number; pageSize: number; total: number } = $props();
  const pages = $derived(Math.max(1, Math.ceil(total / pageSize)));
</script>

{#if pages > 1}
  <nav class="row pagination">
    <button type="button" class="btn small" disabled={page <= 1} onclick={() => page--}>{i18n.t.app.previous}</button>
    <span class="muted">{i18n.t.app.page(page, pages)}</span>
    <button type="button" class="btn small" disabled={page >= pages} onclick={() => page++}>{i18n.t.app.next}</button>
  </nav>
{/if}

<style>
  .pagination {
    justify-content: center;
    margin-top: 1rem;
  }
</style>
