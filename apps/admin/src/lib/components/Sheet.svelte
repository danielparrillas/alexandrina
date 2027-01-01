<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import { i18n } from '#lib/i18n.svelte.ts';

  /**
   * Panel lateral que entra desde la derecha (o desde la izquierda con
   * `side="left"`, como el menú en móvil). Usa el `<dialog>` nativo, así que
   * atrapa el foco y se cierra con Escape o con clic en el fondo. Úsalo siempre
   * con `bind:open`, para que el padre sepa cuándo se cerró.
   */
  let {
    open = $bindable(false),
    title,
    side = 'right',
    children,
    footer,
  }: { open?: boolean; title: string; side?: 'left' | 'right'; children: Snippet; footer?: Snippet } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  const titleId = $props.id();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  // Un clic en el fondo llega al propio <dialog>, no a su contenido.
  function onclick(event: MouseEvent) {
    if (event.target === dialog) open = false;
  }
</script>

<dialog bind:this={dialog} class={['sheet', side]} aria-labelledby={titleId} onclose={() => (open = false)} {onclick}>
  <div class="panel">
    <header>
      <h2 id={titleId}>{title}</h2>
      <button type="button" class="btn icon-only close" title={i18n.t.app.close} aria-label={i18n.t.app.close} onclick={() => (open = false)}>
        <X size={18} />
      </button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer class="row">{@render footer()}</footer>{/if}
  </div>
</dialog>

<style>
  .sheet {
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--border);
    width: min(440px, 100vw);
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow);
  }
  .sheet.left {
    margin: 0 auto 0 0;
    border-left: 0;
    border-right: 1px solid var(--border);
    width: min(300px, 85vw);
  }
  /* Entra y sale por su lado. `@starting-style` da el estado inicial al abrir;
     `allow-discrete` mantiene el panel visible mientras se cierra. */
  .sheet {
    transform: translateX(100%);
    transition:
      transform 0.22s ease,
      overlay 0.22s allow-discrete,
      display 0.22s allow-discrete;
  }
  .sheet[open] {
    transform: none;
  }
  @starting-style {
    .sheet[open] {
      transform: translateX(100%);
    }
  }
  .sheet.left {
    transform: translateX(-100%);
  }
  .sheet.left[open] {
    transform: none;
  }
  @starting-style {
    .sheet.left[open] {
      transform: translateX(-100%);
    }
  }
  .sheet::backdrop {
    background: rgb(20 16 10 / 0);
    transition:
      background-color 0.22s ease,
      overlay 0.22s allow-discrete,
      display 0.22s allow-discrete;
  }
  .sheet[open]::backdrop {
    background: rgb(20 16 10 / 0.45);
    backdrop-filter: blur(3px);
  }
  @starting-style {
    .sheet[open]::backdrop {
      background: rgb(20 16 10 / 0);
    }
  }
  /* Con «reducir movimiento» se desvanece en lugar de deslizarse. */
  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .sheet.left {
      transform: none;
      opacity: 0;
      transition:
        opacity 0.2s ease,
        overlay 0.2s allow-discrete,
        display 0.2s allow-discrete;
    }
    .sheet[open] {
      opacity: 1;
    }
    @starting-style {
      .sheet[open],
      .sheet.left[open] {
        transform: none;
        opacity: 0;
      }
    }
  }
  .panel {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 1rem 0.75rem 1.25rem;
    border-bottom: 1px solid var(--border);
  }
  header h2 {
    margin: 0;
  }
  .close {
    border-color: transparent;
  }
  .body {
    flex: 1;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    padding: 1rem 1.25rem;
  }
  footer {
    justify-content: flex-end;
    padding: 0.75rem 1.25rem;
    border-top: 1px solid var(--border);
  }
</style>
