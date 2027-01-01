<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { type Snippet, tick } from 'svelte';
  import { i18n } from '#lib/i18n.svelte.ts';

  let {
    open = $bindable(false),
    title,
    subtitle = '',
    busy = false,
    canSave = true,
    onsave,
    onopened,
    children,
  }: {
    open?: boolean;
    title: string;
    subtitle?: string;
    busy?: boolean;
    canSave?: boolean;
    onsave: () => void;
    /** Tras abrirse, p. ej. para poner el cursor en el editor. */
    onopened?: () => void;
    children: Snippet;
  } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  const titleId = $props.id();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Tras montarse el contenido (el editor crea su vista en un efecto).
      tick().then(() => onopened?.());
    }
    if (!open && dialog.open) dialog.close();
  });
</script>

<!--
  Editor de contenido a pantalla completa, con su propia barra para guardar y
  cerrar. Úsalo siempre con `bind:open`: se cierra solo (Escape, ✕).
-->
<dialog bind:this={dialog} class="screen" onclose={() => (open = false)} aria-labelledby={titleId}>
  <header>
    <button type="button" class="btn icon-only" title={i18n.t.app.close} aria-label={i18n.t.app.close} onclick={() => (open = false)}>
      <X size={18} />
    </button>
    <div class="titles">
      <h2 id={titleId}>{title}</h2>
      {#if subtitle}<span class="muted">{subtitle}</span>{/if}
    </div>
    <button type="button" class="btn primary" disabled={busy || !canSave} onclick={onsave}>
      {busy ? i18n.t.app.saving : i18n.t.app.save}
    </button>
  </header>
  <div class="body">
    {#if open}{@render children()}{/if}
  </div>
</dialog>

<style>
  .screen {
    margin: 0;
    padding: 0;
    border: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    background: var(--bg);
    color: var(--text);
    display: flex;
    flex-direction: column;
  }
  .screen:not([open]) {
    display: none;
  }
  /* Entra y sale desvaneciéndose, como los demás diálogos. */
  .screen {
    opacity: 0;
    transition:
      opacity 0.18s ease,
      overlay 0.18s allow-discrete,
      display 0.18s allow-discrete;
  }
  .screen[open] {
    opacity: 1;
  }
  @starting-style {
    .screen[open] {
      opacity: 0;
    }
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    height: var(--header-height);
    padding: 0 1.25rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    flex-shrink: 0;
  }
  .titles {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .titles span {
    font-size: 0.85rem;
    white-space: nowrap;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 1.5rem 2rem;
  }
  @media (max-width: 640px) {
    header {
      padding: 0 0.75rem;
      gap: 0.5rem;
    }
    .titles span {
      display: none;
    }
    .body {
      padding: 0 0.5rem 1rem;
    }
  }
</style>
