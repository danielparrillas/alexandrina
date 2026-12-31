<script lang="ts">
  import { page } from '$app/state';
  import PostEditor from '#lib/components/PostEditor.svelte';
</script>

<!-- Al cambiar de post se crea un editor nuevo. -->
{#key page.params.id}
  <PostEditor postId={page.params.id ?? null} />
{/key}
