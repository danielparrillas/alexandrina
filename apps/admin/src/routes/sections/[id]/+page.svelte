<script lang="ts">
  import { page } from '$app/state';
  import SectionEditor from '#lib/components/SectionEditor.svelte';
</script>

<!-- Al cambiar de sección se crea un editor nuevo. -->
{#key page.params.id}
  <SectionEditor sectionId={page.params.id ?? null} />
{/key}
