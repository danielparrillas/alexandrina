<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Upload from '@lucide/svelte/icons/upload';
  import { MEDIA_FORMATS, type MediaKind } from '@repo/shared/schemas';
  import { untrack } from 'svelte';
  import { errorText } from '#lib/errors.ts';
  import { formatBytes, i18n } from '#lib/i18n.svelte.ts';
  import { checkFile, runQueue, type UploadStatus } from '#lib/upload-queue.ts';
  import { uploadFile, type MediaItem } from '#lib/upload.ts';
  import Dialog from './Dialog.svelte';

  let {
    open = $bindable(false),
    kind,
    multiple = true,
    onuploaded,
    upload = uploadFile,
  }: {
    open?: boolean;
    /** Solo admite archivos de este tipo. */
    kind?: MediaKind;
    /** Sin `multiple`, se sube un solo archivo (al elegir uno para un post). */
    multiple?: boolean;
    /** Cada archivo subido con éxito, en cuanto termina. */
    onuploaded?: (item: MediaItem) => void;
    /** Inyectable en las pruebas; por defecto, la subida real a la API. */
    upload?: (file: File, onProgress: (fraction: number) => void) => Promise<MediaItem>;
  } = $props();

  type Entry = { id: number; file: File; status: UploadStatus; progress: number; error: string };

  let entries = $state<Entry[]>([]);
  let dragging = $state(false);
  let nextId = 0;
  // Cuenta las entradas y salidas del arrastre: cruzar un hijo de la zona dispara
  // `dragleave` en el padre aunque el puntero siga dentro.
  let dragDepth = 0;

  const accept = $derived(
    Object.entries(MEDIA_FORMATS)
      .filter(([, format]) => !kind || format.kind === kind)
      .map(([ext]) => `.${ext}`)
      .join(','),
  );
  const busy = $derived(entries.some((entry) => entry.status === 'pending' || entry.status === 'uploading'));
  const doneCount = $derived(entries.filter((entry) => entry.status === 'done').length);

  // Al volver a abrir sin subidas en curso, la lista empieza vacía. Solo depende de
  // `open`: si no, al terminar la última subida la lista se borraría con el diálogo abierto.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      if (!busy) entries = [];
    });
  });

  async function add(files: File[]) {
    const chosen = multiple ? files : files.slice(0, 1);
    if (chosen.length === 0) return;
    const added = chosen.map((file): Entry => {
      const code = checkFile(file, kind);
      return {
        id: nextId++,
        file,
        status: code ? 'error' : 'pending',
        progress: 0,
        error: code ? i18n.t.errors[code] : '',
      };
    });
    entries.push(...added);
    // Las entradas reactivas: las de `added` son copias sin proxy.
    const queued = entries.filter((entry) => added.some((a) => a.id === entry.id) && entry.status === 'pending');
    await runQueue(queued, async (entry) => {
      entry.status = 'uploading';
      try {
        const created = await upload(entry.file, (fraction) => (entry.progress = fraction));
        entry.progress = 1;
        entry.status = 'done';
        onuploaded?.(created);
      } catch (e) {
        entry.status = 'error';
        entry.error = errorText(e);
      }
    });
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

  function statusText(entry: Entry): string {
    if (entry.status === 'pending') return i18n.t.media.status.pending;
    if (entry.status === 'uploading') return `${Math.round(entry.progress * 100)} %`;
    if (entry.status === 'done') return i18n.t.media.status.done;
    return entry.error;
  }
</script>

<!-- Con el diálogo abierto, soltar fuera de la zona no hace nada: el navegador no abre el archivo ni sale del panel. -->
<svelte:window
  ondragover={(event) => open && hasFiles(event) && event.preventDefault()}
  ondrop={(event) => open && hasFiles(event) && event.preventDefault()}
/>

<Dialog bind:open title={i18n.t.media.upload}>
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

  {#if entries.length > 0}
    <p class="summary" aria-live="polite">{i18n.t.media.uploadedCount(doneCount, entries.length)}</p>
    <ul class="files">
      {#each entries as entry (entry.id)}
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

  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (open = false)}>
      {busy ? i18n.t.media.continueInBackground : i18n.t.app.close}
    </button>
  {/snippet}
</Dialog>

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
    max-height: 40vh;
    overflow-y: auto;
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
