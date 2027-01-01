<script lang="ts">
  import File from '@lucide/svelte/icons/file';
  import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
  import FileText from '@lucide/svelte/icons/file-text';
  import Link from '@lucide/svelte/icons/link';
  import Presentation from '@lucide/svelte/icons/presentation';
  import Search from '@lucide/svelte/icons/search';
  import Trash from '@lucide/svelte/icons/trash';
  import Upload from '@lucide/svelte/icons/upload';
  import { MEDIA_FORMATS, MEDIA_KINDS, type MediaKind } from '@repo/shared/schemas';
  import { api, mediaUrl, unwrap } from '#lib/api.ts';
  import { errorText } from '#lib/errors.ts';
  import { formatBytes, formatDate, i18n } from '#lib/i18n.svelte.ts';
  import { mediaFileType, mediaFormatLabel, type MediaFileType } from '#lib/media.ts';
  import { session } from '#lib/session.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';
  import { uploadFile, type MediaItem } from '#lib/upload.ts';
  import Dialog from './Dialog.svelte';
  import Pagination from './Pagination.svelte';

  let {
    kind: fixedKind,
    onpick,
  }: {
    /** Limita la biblioteca a un tipo (por ejemplo, al elegir una portada). */
    kind?: MediaKind;
    /** Con esta función la biblioteca sirve para elegir un archivo. */
    onpick?: (item: MediaItem) => void;
  } = $props();

  const DOCUMENT_ICONS = {
    pdf: FileText,
    word: FileText,
    excel: FileSpreadsheet,
    powerpoint: Presentation,
    other: File,
  } satisfies Record<Exclude<MediaFileType, 'image'>, typeof File>;

  /** Tipo, etiqueta del formato e icono (para los documentos) de un archivo. */
  function describe(item: MediaItem) {
    const type = mediaFileType(item.originalName);
    return { type, format: mediaFormatLabel(item.originalName), Icon: type === 'image' ? File : DOCUMENT_ICONS[type] };
  }

  const PAGE_SIZE = 24;
  let items = $state<MediaItem[]>([]);
  let total = $state(0);
  let page = $state(1);
  let q = $state('');
  let kindFilter = $state<MediaKind | ''>('');
  let error = $state('');
  let uploads = $state<{ name: string; progress: number }[]>([]);
  let toDelete = $state<MediaItem | null>(null);
  let confirmOpen = $state(false);

  const kind = $derived(fixedKind ?? (kindFilter || undefined));
  const accept = $derived(
    Object.entries(MEDIA_FORMATS)
      .filter(([, format]) => !kind || format.kind === kind)
      .map(([ext]) => `.${ext}`)
      .join(','),
  );

  async function load() {
    try {
      const result = await unwrap(
        api.admin.media.$get({
          query: { page: String(page), pageSize: String(PAGE_SIZE), ...(kind ? { kind } : {}), ...(q ? { q } : {}) },
        }),
      );
      items = result.items as MediaItem[];
      total = result.total;
      error = '';
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    void page;
    void kind;
    load();
  });

  function search(event: SubmitEvent) {
    event.preventDefault();
    page = 1;
    load();
  }

  async function upload(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    for (const file of files) {
      const entry = { name: file.name, progress: 0 };
      uploads.push(entry);
      const tracked = uploads[uploads.length - 1];
      try {
        const created = await uploadFile(file, (fraction) => {
          if (tracked) tracked.progress = fraction;
        });
        if (onpick && files.length === 1) onpick(created);
      } catch (e) {
        toast.error(`${file.name}: ${errorText(e)}`);
      } finally {
        uploads = uploads.filter((u) => u !== tracked);
      }
    }
    page = 1;
    await load();
  }

  async function remove() {
    if (!toDelete) return;
    try {
      await unwrap(api.admin.media[':id'].$delete({ param: { id: toDelete.id } }));
      await load();
    } catch (e) {
      toast.error(errorText(e));
    }
    confirmOpen = false;
  }

  async function copy(item: MediaItem) {
    await navigator.clipboard.writeText(mediaUrl(item.key));
    toast.success(i18n.t.media.copied);
  }
</script>

<div class="toolbar">
  <form class="filters" onsubmit={search}>
    <div class="search">
      <Search size={16} />
      <input type="search" bind:value={q} placeholder={i18n.t.app.search} aria-label={i18n.t.app.search} />
    </div>
    {#if !fixedKind}
      <select class="kind" bind:value={kindFilter} onchange={() => (page = 1)} aria-label={i18n.t.media.title}>
        <option value="">{i18n.t.app.all}</option>
        {#each MEDIA_KINDS as value (value)}<option {value}>{i18n.t.media.kinds[value]}</option>{/each}
      </select>
    {/if}
    <button class="btn" type="submit">{i18n.t.app.search}</button>
  </form>
  <label class="btn primary upload">
    <Upload size={16} />
    {i18n.t.media.upload}
    <input type="file" multiple={!onpick} {accept} onchange={upload} class="visually-hidden" />
  </label>
</div>
<p class="hint">{i18n.t.media.allowed} {i18n.t.media.publicWarning}</p>

{#each uploads as item (item)}
  <div class="progress">
    <span>{i18n.t.media.uploading(item.name)}</span>
    <progress max="1" value={item.progress}></progress>
  </div>
{/each}

{#if error}<div class="alert error" role="alert">{error}</div>{/if}

{#if items.length === 0}
  <p class="muted">{i18n.t.media.empty}</p>
{:else}
  <ul class="grid">
    {#each items as item (item.id)}
      {@render card(item, describe(item))}
    {/each}
  </ul>
  <Pagination bind:page pageSize={PAGE_SIZE} {total} />
{/if}

{#snippet card(item: MediaItem, file: ReturnType<typeof describe>)}
  <li class="file {file.type}">
    <button type="button" class="thumb" disabled={!onpick} onclick={() => onpick?.(item)} title={item.originalName}>
      {#if file.type === 'image'}
        <img src={mediaUrl(item.key)} alt={item.originalName} loading="lazy" />
      {:else}
        <span class="doc-icon"><file.Icon size={40} strokeWidth={1.5} /></span>
      {/if}
      {#if file.format}<span class="format" title={i18n.t.media.fileTypes[file.type]}>{file.format}</span>{/if}
    </button>
    <div class="meta">
      <strong title={item.originalName}>{item.originalName}</strong>
      <span class="muted">{formatBytes(item.size)} · {formatDate(item.createdAt)}</span>
      {#if !onpick}
        <div class="actions">
          <button
            type="button"
            class="btn small icon-only"
            title={i18n.t.media.copyLink}
            aria-label="{i18n.t.media.copyLink}: {item.originalName}"
            onclick={() => copy(item)}><Link size={14} /></button
          >
          {#if session.isAdmin}
            <button
              type="button"
              class="btn small icon-only danger"
              title={i18n.t.app.delete}
              aria-label="{i18n.t.app.delete}: {item.originalName}"
              onclick={() => {
                toDelete = item;
                confirmOpen = true;
              }}><Trash size={14} /></button
            >
          {/if}
        </div>
      {/if}
    </div>
  </li>
{/snippet}

<Dialog bind:open={confirmOpen} title={i18n.t.app.delete}>
  <p>{toDelete ? i18n.t.media.deleteConfirm(toDelete.originalName) : ''}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (confirmOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={remove}>{i18n.t.app.delete}</button>
  {/snippet}
</Dialog>

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    margin-bottom: 0.25rem;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    flex: 1;
    min-width: min(100%, 320px);
  }
  .search {
    position: relative;
    flex: 1;
    min-width: 180px;
    color: var(--muted);
  }
  .search :global(svg) {
    position: absolute;
    inset-inline-start: 0.6rem;
    top: 50%;
    translate: 0 -50%;
    pointer-events: none;
  }
  .search input {
    padding-inline-start: 2rem;
  }
  .kind {
    width: auto;
  }
  .upload {
    position: relative;
    margin: 0;
    font-weight: 400;
  }
  /* Móvil: buscador, tipo y botón en una sola línea; subir, debajo a lo ancho. */
  @media (max-width: 640px) {
    .filters {
      flex-wrap: nowrap;
      min-width: 0;
      flex-basis: 100%;
    }
    .search {
      min-width: 0;
    }
    .kind {
      flex: 0 0 7.5rem;
    }
    .upload {
      flex: 1 1 100%;
      justify-content: center;
    }
  }
  .progress {
    display: grid;
    grid-template-columns: 1fr 200px;
    gap: 1rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  progress {
    width: 100%;
  }
  .grid {
    list-style: none;
    padding: 0;
    margin: 1rem 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 0.75rem;
  }
  /* Cada tipo tiene su color: el icono, la etiqueta del formato y el fondo de la miniatura. */
  .file {
    --type-color: var(--muted);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface);
    transition: border-color 0.15s;
  }
  .file:hover {
    border-color: color-mix(in oklab, var(--type-color) 45%, var(--border));
  }
  .file.image {
    --type-color: light-dark(#475569, #cbd5e1);
  }
  .file.pdf {
    --type-color: light-dark(#dc2626, #f87171);
  }
  .file.word {
    --type-color: light-dark(#2563eb, #60a5fa);
  }
  .file.excel {
    --type-color: light-dark(#16a34a, #4ade80);
  }
  .file.powerpoint {
    --type-color: light-dark(#ea580c, #fb923c);
  }
  .thumb {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    aspect-ratio: 4 / 3;
    border: none;
    border-bottom: 1px solid var(--border);
    background: color-mix(in oklab, var(--type-color) 9%, var(--bg));
    color: var(--type-color);
    padding: 0;
    cursor: pointer;
  }
  .thumb:disabled {
    cursor: default;
  }
  .doc-icon {
    display: grid;
    place-items: center;
    width: 4.5rem;
    height: 4.5rem;
    border-radius: 50%;
    background: color-mix(in oklab, var(--type-color) 14%, transparent);
  }
  .format {
    position: absolute;
    top: 0.5rem;
    inset-inline-start: 0.5rem;
    padding: 0.05rem 0.45rem;
    border-radius: 4px;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #fff;
    background: light-dark(var(--type-color), color-mix(in oklab, var(--type-color) 55%, #000));
  }
  .image .format {
    background: rgb(15 23 42 / 0.75);
  }
  /* Fuera del flujo: así la altura de la imagen no estira la miniatura por
     encima de su 4:3 (una foto vertical alargaba la tarjeta y toda la fila). */
  .thumb img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .meta {
    padding: 0.5rem;
    display: grid;
    gap: 0.15rem;
    font-size: 0.85rem;
  }
  .meta strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .actions {
    display: flex;
    gap: 0.35rem;
    margin-top: 0.35rem;
  }
  /* Móvil: miniaturas más bajas y las acciones sobre la esquina de la miniatura,
     en vez de en una línea propia. */
  @media (max-width: 640px) {
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 0.5rem;
    }
    .file {
      position: relative;
    }
    .thumb {
      aspect-ratio: 3 / 2;
    }
    .doc-icon {
      width: 3.25rem;
      height: 3.25rem;
    }
    .doc-icon :global(svg) {
      width: 28px;
      height: 28px;
    }
    .meta {
      padding: 0.4rem 0.5rem;
      gap: 0;
      font-size: 0.8rem;
    }
    .meta > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .actions {
      position: absolute;
      top: 0.35rem;
      inset-inline-end: 0.35rem;
      margin: 0;
      gap: 0.25rem;
    }
    .actions .btn {
      background: color-mix(in oklab, var(--surface) 85%, transparent);
      backdrop-filter: blur(4px);
    }
  }
</style>
