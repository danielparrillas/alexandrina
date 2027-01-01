<script lang="ts">
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Link from '@lucide/svelte/icons/link';
  import { mediaUrl } from '#lib/api.ts';
  import { formatBytes, i18n } from '#lib/i18n.svelte.ts';
  import type { MediaItem } from '#lib/upload.ts';
  import Dialog from './Dialog.svelte';

  let {
    open = $bindable(false),
    item,
    oncopy,
  }: {
    open?: boolean;
    /** La imagen a mostrar; se conserva al cerrar para que no desaparezca durante la animación. */
    item: MediaItem | null;
    oncopy: (item: MediaItem) => void;
  } = $props();

  // Las dimensiones se conocen al cargar la imagen; la API no las guarda.
  let size = $state<{ width: number; height: number } | null>(null);
  $effect(() => {
    void item?.key;
    size = null;
  });
</script>

<Dialog bind:open title={item?.originalName ?? ''} wide>
  {#if item}
    <div class="stage">
      <img
        src={mediaUrl(item.key)}
        alt={item.originalName}
        onload={(event) => {
          const image = event.currentTarget as HTMLImageElement;
          size = { width: image.naturalWidth, height: image.naturalHeight };
        }}
      />
    </div>
    <p class="muted details">
      {formatBytes(item.size)}
      {#if size}· {i18n.t.media.dimensions(size.width, size.height)}{/if}
    </p>
  {/if}
  {#snippet actions()}
    {#if item}
      <a class="btn" href={mediaUrl(item.key)} target="_blank" rel="noopener"><ExternalLink size={16} /> {i18n.t.media.openOriginal}</a>
      <button type="button" class="btn" onclick={() => item && oncopy(item)}><Link size={16} /> {i18n.t.media.copyLink}</button>
    {/if}
    <button type="button" class="btn primary" onclick={() => (open = false)}>{i18n.t.app.close}</button>
  {/snippet}
</Dialog>

<style>
  /* Fondo a cuadros: se distinguen las zonas transparentes de un PNG o WebP. */
  .stage {
    display: grid;
    place-items: center;
    border-radius: 6px;
    overflow: hidden;
    background: repeating-conic-gradient(color-mix(in oklab, var(--border) 60%, transparent) 0 25%, transparent 0 50%) 0 0 / 20px 20px;
  }
  img {
    display: block;
    max-width: 100%;
    max-height: calc(100dvh - 14rem);
    object-fit: contain;
  }
  .details {
    margin: 0.6rem 0 0;
    font-size: 0.875rem;
  }
  .btn :global(svg) {
    vertical-align: -3px;
  }
</style>
