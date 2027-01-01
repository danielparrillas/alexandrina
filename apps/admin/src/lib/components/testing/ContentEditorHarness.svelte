<script lang="ts">
  // Solo para pruebas: guarda el Markdown como lo haría PostEditor y permite cambiarlo
  // desde fuera (otra traducción, «Copiar desde…»).
  import ContentEditor from '../ContentEditor.svelte';

  let { initial = '', replacement = '' }: { initial?: string; replacement?: string } = $props();
  // svelte-ignore state_referenced_locally
  let value = $state(initial);
  let changes = $state(0);
</script>

<button type="button" onclick={() => (value = replacement)}>Reemplazar desde fuera</button>
<pre data-testid="value">{value}</pre>
<output data-testid="changes">{changes}</output>

<ContentEditor
  id="content"
  {value}
  mediaUrl="https://media.example.com"
  onpickmedia={() => undefined}
  onchange={(next) => {
    value = next;
    changes += 1;
  }}
/>
