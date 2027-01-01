<script lang="ts">
  import X from '@lucide/svelte/icons/x';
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
  const titleId = $props.id();

  // Un clic en el fondo llega al propio <dialog>, no a su contenido.
  function onclick(event: MouseEvent) {
    if (event.target === dialog) open = false;
  }

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<!--
  Diálogo nativo: no usa alert ni confirm del navegador. Úsalo siempre con
  `bind:open`: se cierra solo (Escape, ✕, clic en el fondo) y el padre debe enterarse.
-->
<dialog bind:this={dialog} class={{ wide }} onclose={() => (open = false)} {onclick} aria-labelledby={titleId}>
  <header>
    <h2 id={titleId}>{title}</h2>
    <button type="button" class="btn icon-only close" title={i18n.t.app.close} aria-label={i18n.t.app.close} onclick={() => (open = false)}>
      <X size={18} />
    </button>
  </header>
  <div class="body">{@render children()}</div>
  {#if actions}<footer class="row">{@render actions()}</footer>{/if}
</dialog>

<style>
  dialog {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 0;
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow);
    width: min(520px, calc(100vw - 2rem));
    max-height: calc(100vh - 2rem);
  }
  /* Entrada y salida: aparece subiendo levemente. `@starting-style` da el estado
     inicial al abrir; `allow-discrete` mantiene el diálogo visible mientras se cierra. */
  dialog {
    opacity: 0;
    transform: translateY(12px) scale(0.97);
    transition:
      opacity 0.18s ease,
      transform 0.18s ease,
      overlay 0.18s allow-discrete,
      display 0.18s allow-discrete;
  }
  dialog[open] {
    opacity: 1;
    transform: none;
  }
  @starting-style {
    dialog[open] {
      opacity: 0;
      transform: translateY(12px) scale(0.97);
    }
  }
  dialog.wide {
    width: min(960px, calc(100vw - 2rem));
  }
  dialog::backdrop {
    background: rgb(20 16 10 / 0);
    transition:
      background-color 0.18s ease,
      overlay 0.18s allow-discrete,
      display 0.18s allow-discrete;
  }
  dialog[open]::backdrop {
    background: rgb(20 16 10 / 0.45);
    backdrop-filter: blur(3px);
  }
  @starting-style {
    dialog[open]::backdrop {
      background: rgb(20 16 10 / 0);
    }
  }
  /* Con «reducir movimiento» solo se desvanece: sin desplazarse ni escalar. */
  @media (prefers-reduced-motion: reduce) {
    dialog,
    dialog[open] {
      transform: none;
    }
    @starting-style {
      dialog[open] {
        transform: none;
      }
    }
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.25rem 0;
  }
  .close {
    border-color: transparent;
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
