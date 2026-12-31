<script lang="ts">
  import { SECTION_ICONS, type SectionIcon } from '@repo/shared/icons';
  import { SECTION_ICON_COMPONENTS } from '#lib/section-icons.ts';

  let { name, size = 20 }: { name: string; size?: number } = $props();

  const Icon = $derived(
    (SECTION_ICONS as readonly string[]).includes(name) ? SECTION_ICON_COMPONENTS[name as SectionIcon] : null,
  );
</script>

{#if Icon}<Icon {size} />{/if}
