<script lang="ts">
  // Solo para pruebas: la página muestra el contenido y lo edita a pantalla completa,
  // como PostEditor y «Acerca de».
  import ContentEditor from '../ContentEditor.svelte';
  import ContentPreview from '../ContentPreview.svelte';
  import ContentScreen from '../ContentScreen.svelte';

  let { initial = '' }: { initial?: string } = $props();
  // svelte-ignore state_referenced_locally
  let value = $state(initial);
  // svelte-ignore state_referenced_locally
  let saved = $state(initial);
  let saves = $state(0);
  let open = $state(false);
  let base = $state('');
  let editor: ContentEditor | undefined = $state();
</script>

<output data-testid="saves">{saves}</output>
<pre data-testid="saved">{saved}</pre>

<ContentPreview {value} mediaUrl="https://media.example.com" onedit={() => ((base = value), (open = true))} />

<ContentScreen
  bind:open
  title="Mi post"
  subtitle="Español"
  canSave={value !== saved}
  changed={value !== base}
  onsave={async () => {
    saved = value;
    base = value;
    saves += 1;
    return true;
  }}
  ondiscard={() => (value = base)}
  onopened={() => editor?.focus()}
>
  {#snippet children(bar)}
  <ContentEditor
    bind:this={editor}
    id="content"
    page
    leading={bar.leading}
    trailing={bar.trailing}
    {value}
    mediaUrl="https://media.example.com"
    onpickmedia={() => undefined}
    onchange={(next) => (value = next)}
  />
  {/snippet}
</ContentScreen>
