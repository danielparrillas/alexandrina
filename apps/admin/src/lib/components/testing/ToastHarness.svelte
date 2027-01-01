<script lang="ts">
  // Solo para pruebas: el Toaster del layout y botones que lanzan avisos.
  import { toast } from '#lib/toast/toast.svelte.ts';
  import Dialog from '../Dialog.svelte';
  import Toaster from '../Toaster.svelte';

  let open = $state(false);
</script>

<button type="button" onclick={() => toast.success('Cambios guardados.')}>Éxito</button>
<button type="button" onclick={() => toast.error('Revisa los campos marcados.')}>Error</button>
<button type="button" onclick={() => (open = true)}>Abrir diálogo</button>

<Dialog bind:open title="Diálogo">
  <button type="button" onclick={() => toast.info('Desde el diálogo')}>Avisar</button>
</Dialog>

<Toaster />
