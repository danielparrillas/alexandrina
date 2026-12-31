<script lang="ts">
  import MediaLibrary from '#lib/components/MediaLibrary.svelte';
  import { i18n } from '#lib/i18n.svelte.ts';
</script>

<h1>{i18n.t.media.title}</h1>
<MediaLibrary />
