<script lang="ts">
  // Solo para pruebas: abre el panel de subida con `bind:open`, como la biblioteca,
  // cuenta los archivos que avisa como subidos y puede desmontarlo (como al cambiar de página).
  import type { MediaItem } from '#lib/upload.ts';
  import type { UploadQueue } from '#lib/uploads.svelte.ts';
  import UploadSheet from '../UploadSheet.svelte';

  let { queue, multiple = true }: { queue: UploadQueue; multiple?: boolean } = $props();
  let open = $state(false);
  let mounted = $state(true);
  let uploaded = $state<string[]>([]);
</script>

<button type="button" onclick={() => (open = true)}>Abrir subida</button>
<button type="button" onclick={() => (mounted = !mounted)}>Cambiar de página</button>
<output data-testid="uploaded">{uploaded.join(',')}</output>

{#if mounted}
  <UploadSheet bind:open {multiple} {queue} onuploaded={(item: MediaItem) => uploaded.push(item.originalName)} />
{/if}
