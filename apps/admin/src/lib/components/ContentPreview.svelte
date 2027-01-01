<script lang="ts">
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import { renderMarkdown } from '@repo/shared/markdown';
  import { i18n } from '#lib/i18n.svelte.ts';

  let {
    value,
    mediaUrl,
    invalid = false,
    onedit,
  }: {
    value: string;
    mediaUrl: string;
    invalid?: boolean;
    /** Abre el editor a pantalla completa. */
    onedit: () => void;
  } = $props();

  const labelId = $props.id();
  const html = $derived(value.trim() ? renderMarkdown(value, { mediaUrl, videoFallbackTitle: i18n.t.posts.videoFallback }) : '');
</script>

<!-- En la página solo se ve el contenido; se escribe en el editor a pantalla completa. -->
<div class="field">
  <div class="row head">
    <span id={labelId} class="label grow">{i18n.t.posts.fields.content}</span>
    <button type="button" class="btn primary small" aria-describedby={labelId} onclick={onedit}>
      <PencilLine size={14} />
      {i18n.t.posts.editContent}
    </button>
  </div>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={{ preview: true, invalid, empty: !html }} onclick={onedit}>
    {#if html}
      <!-- renderMarkdown usa html:false y solo admite media: y youtube: como recursos. -->
      <div class="content" inert>{@html html}</div>
    {:else}
      <p class="muted">{i18n.t.posts.contentEmpty}</p>
    {/if}
  </div>
</div>

<style>
  .head {
    margin-bottom: 0.35rem;
  }
  .label {
    font-weight: 550;
    font-size: 0.92rem;
  }
  /* Vista recortada: las primeras líneas, con un desvanecido abajo. */
  .preview {
    position: relative;
    max-height: 260px;
    overflow: hidden;
    padding: 0.75rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    cursor: pointer;
    transition: border-color 0.12s ease;
  }
  .preview:hover {
    border-color: var(--muted);
  }
  .preview.invalid {
    border-color: var(--danger);
  }
  .preview:not(.empty)::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 4rem;
    background: linear-gradient(transparent, var(--surface));
    pointer-events: none;
  }
  .preview p.muted {
    margin: 0;
  }
  .content {
    line-height: 1.6;
  }
  .content :global(:first-child) {
    margin-top: 0;
  }
  .content :global(img),
  .content :global(iframe) {
    max-width: 100%;
    border-radius: 0.5rem;
  }
  .content :global(iframe) {
    aspect-ratio: 16 / 9;
    width: 100%;
    border: 0;
  }
</style>
