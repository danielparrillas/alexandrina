<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Upload from '@lucide/svelte/icons/upload';
  import { MEDIA_FORMATS, type MediaKind } from '@repo/shared/schemas';
  import { onDestroy, untrack } from 'svelte';
  import { formatBytes, i18n } from '#lib/i18n.svelte.ts';
  import type { MediaItem } from '#lib/upload.ts';
  import { uploads, type UploadEntry, type UploadQueue } from '#lib/uploads.svelte.ts';
  import Sheet from './Sheet.svelte';

  let {
    open = $bindable(false),
    kind,
    multiple = true,
    onuploaded,
    queue = uploads,
  }: {
    open?: boolean;
    /** Solo admite archivos de este tipo. */
    kind?: MediaKind;
    /** Sin `multiple`, se sube un solo archivo (al elegir uno para un post). */
    multiple?: boolean;
    /** Cada archivo que se eligió aquí y se subió con éxito, en cuanto termina. */
    onuploaded?: (item: MediaItem) => void;
    /** La cola de todo el panel; las pruebas usan una propia. */
    queue?: UploadQueue;
  } = $props();

  let dragging = $state(false);
  // Cuenta las entradas y salidas del arrastre: cruzar un hijo de la zona dispara
  // `dragleave` en el padre aunque el puntero siga dentro.
  let dragDepth = 0;
  // Las subidas siguen aunque este componente desaparezca (otra página, selector
  // cerrado); entonces ya no se avisa a quien lo abrió.
  let alive = true;
  onDestroy(() => (alive = false));

  const accept = $derived(
    Object.entries(MEDIA_FORMATS)
      .filter(([, format]) => !kind || format.kind === kind)
      .map(([ext]) => `.${ext}`)
      .join(','),
  );

  // Al abrir: si hay subidas en curso, se ven tal como van; si no, la lista empieza
  // vacía. Solo depende de `open`: si no, al terminar la última subida la lista se
  // borraría con el panel abierto.
  $effect(() => {
    if (!open) return;
    untrack(() => queue.clearIfIdle());
  });

  function add(files: File[]) {
    const chosen = multiple ? files : files.slice(0, 1);
    queue.add(chosen, { kind, onuploaded: (item) => alive && onuploaded?.(item) });
  }

  function onchange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    add(files);
  }

  function hasFiles(event: DragEvent) {
    return event.dataTransfer?.types.includes('Files') ?? false;
  }

  function ondragenter(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth++;
    dragging = true;
  }

  function ondragover(event: DragEvent) {
    if (!hasFiles(event)) return;
    // Sin esto el navegador abre el archivo en vez de soltarlo aquí.
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function ondragleave() {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dragging = false;
  }

  function ondrop(event: DragEvent) {
    event.preventDefault();
    dragDepth = 0;
    dragging = false;
    add([...(event.dataTransfer?.files ?? [])]);
  }

  function statusText(entry: UploadEntry): string {
    if (entry.status === 'pending') return i18n.t.media.status.pending;
    if (entry.status === 'uploading') return `${Math.round(entry.progress * 100)} %`;
    if (entry.status === 'done') return i18n.t.media.status.done;
    return entry.error;
  }
</script>

<!-- Con el panel abierto, soltar fuera de la zona no hace nada: el navegador no abre el archivo ni sale del panel. -->
<svelte:window
  ondragover={(event) => open && hasFiles(event) && event.preventDefault()}
  ondrop={(event) => open && hasFiles(event) && event.preventDefault()}
/>

<Sheet bind:open title={i18n.t.media.upload}>
  <label
    class={{ dropzone: true, dragging }}
    {ondragenter}
    {ondragover}
    {ondragleave}
    {ondrop}
  >
    <Upload size={28} />
    <strong>{multiple ? i18n.t.media.dropHere : i18n.t.media.dropHereOne}</strong>
    <span class="muted">{i18n.t.media.orChoose}</span>
    <input type="file" {multiple} {accept} {onchange} class="visually-hidden" />
  </label>
  <p class="hint">{i18n.t.media.allowed}</p>
  <p class="hint">{i18n.t.media.publicWarning}</p>

  {#if queue.entries.length > 0}
    <p class="summary" aria-live="polite">{i18n.t.media.uploadedCount(queue.done, queue.entries.length)}</p>
    <ul class="files">
      {#each queue.entries as entry (entry.id)}
        <li class={entry.status}>
          <div class="line">
            <span class="icon" aria-hidden="true">
              {#if entry.status === 'done'}<CircleCheck size={16} />{:else if entry.status === 'error'}<CircleAlert size={16} />{/if}
            </span>
            <strong class="name" title={entry.file.name}>{entry.file.name}</strong>
            <span class="muted size">{formatBytes(entry.file.size)}</span>
          </div>
          <progress max="1" value={entry.progress} aria-label={entry.file.name}></progress>
          <span class="status">{statusText(entry)}</span>
        </li>
      {/each}
    </ul>
  {/if}

  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (open = false)}>
      {queue.active > 0 ? i18n.t.media.continueInBackground : i18n.t.app.close}
    </button>
  {/snippet}
</Sheet>

<style>
  .dropzone {
    display: grid;
    justify-items: center;
    gap: 0.35rem;
    padding: 1.75rem 1rem;
    margin: 0 0 0.75rem;
    border: 2px dashed var(--border);
    border-radius: var(--radius);
    text-align: center;
    font-weight: 400;
    color: var(--muted);
    cursor: pointer;
    transition:
      border-color 0.15s,
      background-color 0.15s;
  }
  .dropzone strong {
    color: var(--text);
  }
  .dropzone:hover,
  .dropzone:focus-within,
  .dropzone.dragging {
    border-color: var(--primary);
    background: color-mix(in oklab, var(--primary) 8%, transparent);
  }
  .dropzone:focus-within {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }
  .hint {
    margin: 0 0 0.35rem;
  }
  .summary {
    margin: 1rem 0 0.5rem;
    font-weight: 500;
  }
  .files {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.6rem;
  }
  .files li {
    display: grid;
    gap: 0.25rem;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    font-size: 0.875rem;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .icon {
    display: inline-flex;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .size {
    flex-shrink: 0;
  }
  progress {
    width: 100%;
    height: 0.4rem;
  }
  .status {
    font-size: 0.8rem;
    color: var(--muted);
  }
  .done .icon,
  .done .status {
    color: var(--success);
  }
  .error .icon,
  .error .status {
    color: var(--danger);
  }
  .error progress {
    display: none;
  }
</style>
