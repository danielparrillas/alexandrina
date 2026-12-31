<script lang="ts">
  import { mediaUrl } from '#lib/api.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import MediaPicker from './MediaPicker.svelte';

  let { label, value = $bindable() }: { label: string; value: string | null | undefined } = $props();
  let picking = $state(false);
</script>

<div class="field">
  <span class="label">{label}</span>
  <div class="row">
    <div class="preview">
      {#if value}<img src={mediaUrl(value)} alt="" />{/if}
    </div>
    <button type="button" class="btn small" onclick={() => (picking = true)}>{i18n.t.media.pickImage}</button>
    {#if value}
      <button type="button" class="btn small" onclick={() => (value = null)}>{i18n.t.media.remove}</button>
    {/if}
  </div>
</div>

<MediaPicker bind:open={picking} kind="IMAGE" onpick={(item) => (value = item.key)} />

<style>
  .label {
    display: block;
    font-weight: 500;
    margin-bottom: 0.25rem;
  }
  .preview {
    width: 96px;
    height: 64px;
    border: 1px dashed var(--border);
    border-radius: 6px;
    background: var(--bg);
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
