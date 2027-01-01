<script lang="ts">
  // Solo para pruebas: abre el visor con `bind:open`, como la biblioteca, con una de dos imágenes.
  import type { MediaItem } from '#lib/upload.ts';
  import ImagePreview from '../ImagePreview.svelte';

  let { items }: { items: MediaItem[] } = $props();
  let open = $state(false);
  let item = $state<MediaItem | null>(null);
  let copied = $state('');
</script>

{#each items as entry (entry.key)}
  <button type="button" onclick={() => ((item = entry), (open = true))}>Ver {entry.originalName}</button>
{/each}
<output data-testid="copied">{copied}</output>

<ImagePreview bind:open {item} oncopy={(chosen) => (copied = chosen.originalName)} />
