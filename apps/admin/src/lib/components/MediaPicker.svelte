<script lang="ts">
  import type { MediaKind } from '@repo/shared/schemas';
  import { i18n } from '#lib/i18n.svelte.ts';
  import type { MediaItem } from '#lib/upload.ts';
  import Dialog from './Dialog.svelte';
  import MediaLibrary from './MediaLibrary.svelte';

  let {
    open = $bindable(false),
    kind,
    onpick,
  }: { open?: boolean; kind?: MediaKind; onpick: (item: MediaItem) => void } = $props();
</script>

<Dialog bind:open title={kind === 'IMAGE' ? i18n.t.media.pickImage : i18n.t.media.pick} wide>
  {#if open}
    <MediaLibrary
      {kind}
      onpick={(item) => {
        onpick(item);
        open = false;
      }}
    />
  {/if}
</Dialog>
