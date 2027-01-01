<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Info from '@lucide/svelte/icons/info';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import X from '@lucide/svelte/icons/x';
  import type { Component } from 'svelte';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { TOAST_DURATION, type Toast, type ToastKind } from '#lib/toast/queue.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';

  const icons: Record<ToastKind, Component> = {
    success: CircleCheck,
    info: Info,
    warning: TriangleAlert,
    error: CircleAlert,
  };

  const shown = $derived(toast.items.map((item) => ({ ...item, Icon: icons[item.kind] })));

  let region: HTMLElement | undefined = $state();
  // Mientras el puntero o el foco están sobre los avisos, no se van: da tiempo a leerlos.
  let paused = $state(false);

  // En la capa superior (popover): así se ven también sobre un diálogo abierto. Al
  // llegar un aviso se vuelve a mostrar para quedar encima del último diálogo.
  $effect(() => {
    const el = region;
    const count = toast.items.length;
    const newest = toast.items.at(-1)?.id;
    if (!el || typeof el.showPopover !== 'function') return;
    void newest;
    if (el.matches(':popover-open')) el.hidePopover();
    if (count > 0) el.showPopover();
  });

  /** Cierra el aviso solo, contando únicamente el tiempo sin pausa. */
  function autoDismiss(_node: HTMLElement, item: Toast) {
    let remaining = TOAST_DURATION[item.kind];
    let started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      started = Date.now();
      timer = setTimeout(() => toast.dismiss(item.id), remaining);
    };
    const stop = () => {
      clearTimeout(timer);
      remaining -= Date.now() - started;
    };
    $effect(() => {
      if (paused) return;
      start();
      return stop;
    });
  }
</script>

<!--
  Los errores se anuncian enseguida (alert); el resto, cuando el lector de pantalla
  termina lo que está leyendo (status).
-->
<section
  bind:this={region}
  class="toaster"
  popover="manual"
  aria-label={i18n.t.app.notifications}
  onmouseenter={() => (paused = true)}
  onmouseleave={() => (paused = false)}
  onfocusin={() => (paused = true)}
  onfocusout={() => (paused = false)}
>
  {#each shown as item (item.id)}
    <div class="toast {item.kind}" role={item.kind === 'error' ? 'alert' : 'status'} {@attach (node) => autoDismiss(node, item)}>
      <span class="icon" aria-hidden="true"><item.Icon size={18} /></span>
      <p>{item.message}</p>
      <button type="button" class="close" title={i18n.t.app.dismiss} aria-label={i18n.t.app.dismiss} onclick={() => toast.dismiss(item.id)}>
        <X size={16} />
      </button>
    </div>
  {/each}
</section>

<style>
  .toaster {
    /* Anula los estilos de popover del navegador (centrado, borde, fondo). */
    position: fixed;
    inset: auto 1.25rem 1.25rem auto;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    overflow: visible;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: min(380px, calc(100vw - 2rem));
    pointer-events: none;
  }
  .toaster:not(:popover-open) {
    display: none;
  }
  .toast {
    pointer-events: auto;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: start;
    gap: 0.6rem;
    padding: 0.7rem 0.6rem 0.7rem 0.85rem;
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow);
    transition:
      opacity 0.2s ease,
      transform 0.2s ease;
    @starting-style {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  .toast.success {
    --accent: var(--success);
  }
  .toast.info {
    --accent: var(--info);
  }
  .toast.warning {
    --accent: var(--warning);
  }
  .toast.error {
    --accent: var(--danger);
  }
  .icon {
    display: inline-flex;
    margin-top: 0.1rem;
    color: var(--accent);
  }
  p {
    margin: 0;
    font-size: 0.92rem;
  }
  .close {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .close:hover {
    background: var(--hover);
    color: var(--text);
  }
  .close:focus-visible {
    outline: 2px solid var(--primary);
  }
  @media (max-width: 640px) {
    .toaster {
      inset: auto 1rem 1rem 1rem;
      width: auto;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
      transform: none;
      @starting-style {
        transform: none;
      }
    }
  }
</style>
