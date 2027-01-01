<script lang="ts">
  // Solo para pruebas: abre el diálogo de subida con `bind:open`, como la biblioteca,
  // y cuenta los archivos que avisa como subidos.
  import type { MediaItem } from '#lib/upload.ts';
  import UploadDialog from '../UploadDialog.svelte';

  let {
    upload,
    multiple = true,
  }: { upload: (file: File, onProgress: (fraction: number) => void) => Promise<MediaItem>; multiple?: boolean } = $props();
  let open = $state(false);
  let uploaded = $state<string[]>([]);
</script>

<button type="button" onclick={() => (open = true)}>Abrir subida</button>
<output data-testid="uploaded">{uploaded.join(',')}</output>

<UploadDialog bind:open {multiple} {upload} onuploaded={(item) => uploaded.push(item.originalName)} />
