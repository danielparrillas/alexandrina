<script lang="ts">
  import type { Snippet } from 'svelte';
  import { i18n } from '#lib/i18n.svelte.ts';

  let {
    open = $bindable(false),
    title,
    wide = false,
    children,
    actions,
  }: { open?: boolean; title: string; wide?: boolean; children: Snippet; actions?: Snippet } = $props();

  let dialog: HTMLDialogElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<!-- Diálogo nativo: no usa alert ni confirm del navegador. -->
<dialog bind:this={dialog} class={{ wide }} onclose={() => (open = false)} aria-labelledby="dialog-title">
  <header>
    <h2 id="dialog-title">{title}</h2>
    <button type="button" class="btn small" onclick={() => (open = false)}>{i18n.t.app.close}</button>
  </header>
  <div class="body">{@render children()}</div>
  {#if actions}<footer class="row">{@render actions()}</footer>{/if}
</dialog>

<style>
  dialog {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 0;
    width: min(520px, calc(100vw - 2rem));
    max-height: calc(100vh - 2rem);
  }
  dialog.wide {
    width: min(960px, calc(100vw - 2rem));
  }
  dialog::backdrop {
    background: rgb(15 23 42 / 0.45);
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.25rem 0;
  }
  header h2 {
    margin: 0;
  }
  .body {
    padding: 1rem 1.25rem;
  }
  footer {
    justify-content: flex-end;
    padding: 0 1.25rem 1.25rem;
  }
</style>
