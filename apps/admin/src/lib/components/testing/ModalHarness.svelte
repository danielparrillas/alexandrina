<script lang="ts">
  // Solo para pruebas: reproduce cómo usan las páginas Dialog y Sheet (un botón que
  // abre, `bind:open` y un botón Cancelar en las acciones).
  import Dialog from '../Dialog.svelte';
  import Sheet from '../Sheet.svelte';

  let { kind = 'dialog' }: { kind?: 'dialog' | 'sheet' } = $props();
  let open = $state(false);
  let target = $state('');

  function ask(name: string) {
    target = name;
    open = true;
  }
</script>

<button type="button" onclick={() => ask('primero')}>Eliminar primero</button>
<button type="button" onclick={() => ask('segundo')}>Eliminar segundo</button>
<output data-testid="state">{open ? 'abierto' : 'cerrado'}</output>

{#if kind === 'dialog'}
  <Dialog bind:open title="Eliminar">
    <p>¿Eliminar {target}?</p>
    {#snippet actions()}
      <button type="button" onclick={() => (open = false)}>Cancelar</button>
    {/snippet}
  </Dialog>
{:else}
  <Sheet bind:open title="Eliminar">
    <p>¿Eliminar {target}?</p>
    {#snippet footer()}
      <button type="button" onclick={() => (open = false)}>Cancelar</button>
    {/snippet}
  </Sheet>
{/if}
