<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { type Snippet, tick } from 'svelte';
  import { i18n } from '#lib/i18n.svelte.ts';
  import Dialog from './Dialog.svelte';

  /** Lo que el editor pone a los lados de su barra: una sola barra para todo. */
  export type ScreenBar = { leading: Snippet; trailing: Snippet };

  let {
    open = $bindable(false),
    title,
    subtitle = '',
    busy = false,
    canSave = true,
    changed = false,
    onsave,
    ondiscard,
    onopened,
    children,
  }: {
    open?: boolean;
    title: string;
    subtitle?: string;
    busy?: boolean;
    canSave?: boolean;
    /** Hay cambios sin guardar en el contenido: al salir se pregunta qué hacer. */
    changed?: boolean;
    /** Guarda; devuelve si se guardó, para saber si se puede salir. */
    onsave: () => Promise<boolean>;
    /** «Salir sin guardar»: el padre deja el contenido como estaba. */
    ondiscard: () => void;
    /** Tras abrirse, p. ej. para poner el cursor en el editor. */
    onopened?: () => void;
    children: Snippet<[ScreenBar]>;
  } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let confirmOpen = $state(false);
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

  /**
   * Escape se atiende aquí, antes que el editor: ProseMirror también lo usa y, al
   * anular la tecla, el navegador ya no avisaría al diálogo. Los diálogos abiertos
   * desde el editor (p. ej. el de video) se cierran solos con su Escape.
   */
  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !(event.target instanceof Element) || event.target.closest('dialog') !== dialog) return;
    event.preventDefault();
    event.stopPropagation();
    requestClose();
  }

  /** ✕ o Escape: con cambios, primero se pregunta si guardar. */
  function requestClose() {
    if (changed) confirmOpen = true;
    else open = false;
  }

  async function saveAndExit() {
    confirmOpen = false;
    if (await onsave()) open = false;
  }

  function discardAndExit() {
    confirmOpen = false;
    ondiscard();
    open = false;
  }
</script>

{#snippet leading()}
  <button type="button" class="btn icon-only close" title={i18n.t.app.close} aria-label={i18n.t.app.close} onclick={requestClose}>
    <X size={18} />
  </button>
  <div class="titles">
    <h2 id={titleId}>{title}</h2>
    {#if subtitle}<span class="muted">{subtitle}</span>{/if}
  </div>
{/snippet}

{#snippet trailing()}
  <button type="button" class="btn primary" disabled={busy || !canSave} onclick={() => onsave()}>
    {busy ? i18n.t.app.saving : i18n.t.app.save}
  </button>
{/snippet}

<!--
  Editor de contenido a pantalla completa: la barra del editor lleva también
  cerrar, el título y «Guardar». Úsalo siempre con `bind:open`.
-->
<dialog
  bind:this={dialog}
  class="screen"
  aria-labelledby={titleId}
  onclose={() => (open = false)}
  onkeydowncapture={onkeydown}
  oncancel={(event) => {
    event.preventDefault();
    requestClose();
  }}
>
  {#if open}{@render children({ leading, trailing })}{/if}
</dialog>

<Dialog bind:open={confirmOpen} title={i18n.t.app.exitEditorTitle}>
  <p>{i18n.t.app.exitEditorText}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (confirmOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn danger" onclick={discardAndExit}>{i18n.t.app.discardAndExit}</button>
    <button type="button" class="btn primary" disabled={busy || !canSave} onclick={saveAndExit}>{i18n.t.app.saveAndExit}</button>
  {/snippet}
</Dialog>

<style>
  .screen {
    margin: 0;
    padding: 0;
    border: 0;
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--bg);
    color: var(--text);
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
  .close {
    border-color: transparent;
    margin-left: -0.35rem;
    flex-shrink: 0;
  }
  .titles {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .titles span {
    font-size: 0.82rem;
    white-space: nowrap;
  }
  @media (max-width: 640px) {
    .titles span {
      display: none;
    }
  }
</style>
