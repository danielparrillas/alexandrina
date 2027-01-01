<script lang="ts">
  import Bold from '@lucide/svelte/icons/bold';
  import Code from '@lucide/svelte/icons/code';
  import Columns2PlusLeft from '@lucide/svelte/icons/columns-2-plus-left';
  import Columns2PlusRight from '@lucide/svelte/icons/columns-2-plus-right';
  import FileText from '@lucide/svelte/icons/file-text';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Italic from '@lucide/svelte/icons/italic';
  import LinkIcon from '@lucide/svelte/icons/link';
  import List from '@lucide/svelte/icons/list';
  import ListOrdered from '@lucide/svelte/icons/list-ordered';
  import Minus from '@lucide/svelte/icons/minus';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Rows2PlusBottom from '@lucide/svelte/icons/rows-2-plus-bottom';
  import Rows2PlusTop from '@lucide/svelte/icons/rows-2-plus-top';
  import Strikethrough from '@lucide/svelte/icons/strikethrough';
  import TableIcon from '@lucide/svelte/icons/table';
  import TextAlignCenter from '@lucide/svelte/icons/text-align-center';
  import TextAlignEnd from '@lucide/svelte/icons/text-align-end';
  import TextAlignStart from '@lucide/svelte/icons/text-align-start';
  import TextQuote from '@lucide/svelte/icons/text-quote';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Video from '@lucide/svelte/icons/video';
  import { renderMarkdown } from '@repo/shared/markdown';
  import { deleteSelection, toggleMark } from 'prosemirror-commands';
  import { history, redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
  import { type Node, Slice } from 'prosemirror-model';
  import { type Command, EditorState } from 'prosemirror-state';
  import { EditorView } from 'prosemirror-view';
  import {
    addColumnAfter,
    addColumnBefore,
    addRowAfter,
    addRowBefore,
    deleteColumn,
    deleteRow,
    deleteTable,
    isInTable,
  } from 'prosemirror-tables';
  import 'prosemirror-tables/style/tables.css';
  import 'prosemirror-view/style/prosemirror.css';
  import { untrack } from 'svelte';
  import {
    baseKeys,
    type BlockKind,
    blockKind,
    buildInputRules,
    buildKeymap,
    columnAlign,
    HEADING_LEVELS,
    insertHorizontalRule,
    insertMarkdownBlock,
    insertTable,
    isInside,
    isMarkActive,
    type LinkRange,
    linkAt,
    removeLink,
    selectedImage,
    setBlock,
    setColumnAlign,
    setImageAttr,
    setLink,
    tablePlugin,
    toggleBlockquote,
    toggleList,
  } from '#lib/editor/commands.ts';
  import { type CellAlign, canEditVisually, MEDIA_PREFIX, parseMarkdown, schema, serializeMarkdown } from '#lib/editor/markdown.ts';
  import { imageKind, imageView, placeholder } from '#lib/editor/views.ts';
  import { formatBytes, i18n } from '#lib/i18n.svelte.ts';
  import { documentLabel, linkHref, youtubeId } from '#lib/posts.ts';
  import { type EditorMode, preferences } from '#lib/preferences.svelte.ts';
  import type { MediaItem } from '#lib/upload.ts';
  import type { Snippet } from 'svelte';
  import Dialog from './Dialog.svelte';
  import MarkdownSource from './MarkdownSource.svelte';

  let {
    id,
    value,
    mediaUrl,
    onchange,
    onpickmedia,
    invalid = false,
    page = false,
    leading,
    trailing,
  }: {
    id: string;
    value: string;
    /** Base pública de los archivos, para ver las imágenes en el editor. */
    mediaUrl: string;
    onchange: (value: string) => void;
    /** Abre la biblioteca; lo elegido vuelve con `insertImage` o `insertDocument`. */
    onpickmedia: (kind: 'IMAGE' | 'DOCUMENT') => void;
    invalid?: boolean;
    /** Hoja centrada y alta, para el editor a pantalla completa. */
    page?: boolean;
    /** En modo hoja, lo que va a los lados de la barra (cerrar, título, guardar). */
    leading?: Snippet;
    trailing?: Snippet;
  } = $props();

  const uid = $props.id();
  const labelId = `${uid}-label`;
  const linkFormId = `${uid}-link`;
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl';

  // `visual` se decide al abrir el contenido y al cambiar de vista, no en cada
  // tecla: si alguien quita una tabla en Markdown, no debe saltar de vista sola.
  let visual = $state(false);
  let blocked = $state(false);
  let preview = $state(false);

  let host: HTMLDivElement | undefined = $state();
  let source: MarkdownSource | undefined = $state();
  let view: EditorView | null = null;
  let editorState = $state.raw<EditorState | null>(null);

  // Último texto que entró o salió del editor, para distinguir los cambios propios
  // de los que llegan de fuera (otra pestaña de idioma, «Copiar desde…», guardar).
  let current: string | null = null;
  // Documento y texto al abrir: si se deshace todo, se devuelve el texto original
  // tal cual, sin la normalización del editor, y el post deja de tener cambios.
  let initialDoc: Node | null = null;
  let initialMarkdown = '';

  let videoOpen = $state(false);
  let videoUrl = $state('');
  let videoTitle = $state('');
  let videoError = $state('');

  let linkOpen = $state(false);
  let linkUrl = $state('');
  let linkText = $state('');
  let linkError = $state('');
  let linkExisting = $state<LinkRange | null>(null);
  let linkNeedsText = $state(false);
  const linkIsDocument = $derived(linkExisting?.href.startsWith(MEDIA_PREFIX) ?? false);

  function decideMode() {
    const wantsVisual = preferences.editorMode === 'visual';
    visual = wantsVisual && canEditVisually(value);
    blocked = wantsVisual && !visual;
  }

  function setMode(mode: EditorMode) {
    if (mode === 'markdown') {
      preferences.editorMode = 'markdown';
      visual = false;
      blocked = false;
      return;
    }
    if (canEditVisually(value)) {
      preferences.editorMode = 'visual';
      preview = false;
      visual = true;
      blocked = false;
    } else {
      blocked = true;
    }
  }

  function createState(markdown: string): EditorState {
    initialDoc = parseMarkdown(markdown);
    initialMarkdown = markdown;
    return EditorState.create({
      doc: initialDoc,
      plugins: [
        buildInputRules(),
        buildKeymap(openLink),
        baseKeys,
        history(),
        tablePlugin,
        placeholder(i18n.t.posts.editor.placeholder),
      ],
    });
  }

  function emit(markdown: string) {
    current = markdown;
    onchange(markdown);
  }

  // Texto plano con aspecto de Markdown (copiado de un editor de texto) se pega con formato.
  const MARKDOWN_HINT = /^(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)|\*\*|\]\(/m;

  $effect(() => {
    if (!visual || !host) return;
    const editor = new EditorView(host, {
      state: createState(untrack(() => value)),
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelId,
        'aria-invalid': untrack(() => String(invalid)),
        class: 'pm-content',
        spellcheck: 'true',
      },
      nodeViews: {
        image: imageView(untrack(() => mediaUrl), {
          videoFallback: i18n.t.posts.videoFallback,
          externalImage: i18n.t.posts.editor.externalImage,
          missingFile: i18n.t.posts.editor.missingFile,
        }),
      },
      handlePaste(pasteView, event) {
        const data = event.clipboardData;
        if (!data || data.types.includes('text/html')) return false;
        const text = data.getData('text/plain');
        if (!MARKDOWN_HINT.test(text)) return false;
        let doc: Node;
        try {
          doc = parseMarkdown(text);
        } catch {
          return false;
        }
        pasteView.dispatch(pasteView.state.tr.replaceSelection(Slice.maxOpen(doc.content)).scrollIntoView());
        return true;
      },
      dispatchTransaction(tr) {
        const next = editor.state.apply(tr);
        editor.updateState(next);
        editorState = next;
        if (tr.docChanged) emit(initialDoc && next.doc.eq(initialDoc) ? initialMarkdown : serializeMarkdown(next.doc));
      },
    });
    view = editor;
    editorState = editor.state;
    return () => {
      editor.destroy();
      view = null;
      editorState = null;
    };
  });

  // Contenido que cambia desde fuera: se vuelve a decidir la vista y, si sigue en
  // visual, se reinicia el editor (con su historial) con el texto nuevo.
  $effect(() => {
    const next = value;
    untrack(() => {
      if (next === current) return;
      current = next;
      decideMode();
      if (visual && view) {
        view.updateState(createState(next));
        editorState = view.state;
      }
    });
  });

  $effect(() => {
    const flag = String(invalid);
    if (view) view.dom.setAttribute('aria-invalid', flag);
  });

  function run(command: Command, focus = true): boolean {
    if (!view) return false;
    const done = command(view.state, view.dispatch, view);
    if (focus) view.focus();
    return done;
  }

  function can(command: Command): boolean {
    return editorState ? command(editorState) : false;
  }

  const { marks, nodes } = schema;
  const snapshot = $derived(editorState);
  const kind = $derived<BlockKind>(snapshot ? blockKind(snapshot) : 'paragraph');
  const otherLabel = $derived.by(() => {
    if (inTable) return i18n.t.posts.editor.table;
    if (!snapshot || kind !== 'other') return i18n.t.posts.editor.mixed;
    const parent = snapshot.selection.$from.parent;
    return parent.type === nodes.heading && snapshot.selection.$from.sameParent(snapshot.selection.$to)
      ? i18n.t.posts.editor.heading(Number(parent.attrs.level))
      : i18n.t.posts.editor.mixed;
  });
  const image = $derived(snapshot ? selectedImage(snapshot) : null);
  const imageType = $derived(image ? imageKind(String(image.attrs.src)).kind : null);
  const inTable = $derived(snapshot ? isInTable(snapshot) : false);
  const align = $derived(snapshot && inTable ? columnAlign(snapshot) : null);

  type Tool = { label: string; keys?: string; icon: typeof Bold; active: boolean; enabled: boolean; action: () => void };

  const tools = $derived.by((): Tool[][] => {
    if (!snapshot) return [];
    const t = i18n.t.posts.editor;
    return [
      [
        { label: t.bold, keys: `${mod}+B`, icon: Bold, active: isMarkActive(snapshot, marks.strong), enabled: can(toggleMark(marks.strong)), action: () => run(toggleMark(marks.strong)) },
        { label: t.italic, keys: `${mod}+I`, icon: Italic, active: isMarkActive(snapshot, marks.em), enabled: can(toggleMark(marks.em)), action: () => run(toggleMark(marks.em)) },
        { label: t.strike, keys: isMac ? '⇧⌘X' : 'Ctrl+Shift+X', icon: Strikethrough, active: isMarkActive(snapshot, marks.strike), enabled: can(toggleMark(marks.strike)), action: () => run(toggleMark(marks.strike)) },
        { label: t.inlineCode, keys: `${mod}+E`, icon: Code, active: isMarkActive(snapshot, marks.code), enabled: can(toggleMark(marks.code)), action: () => run(toggleMark(marks.code)) },
        { label: t.link, keys: `${mod}+K`, icon: LinkIcon, active: linkAt(snapshot) !== null, enabled: kind !== 'code', action: openLink },
      ],
      [
        { label: t.bulletList, icon: List, active: isInside(snapshot, nodes.bullet_list), enabled: can(toggleList(nodes.bullet_list)), action: () => run(toggleList(nodes.bullet_list)) },
        { label: t.orderedList, icon: ListOrdered, active: isInside(snapshot, nodes.ordered_list), enabled: can(toggleList(nodes.ordered_list)), action: () => run(toggleList(nodes.ordered_list)) },
        { label: t.quote, icon: TextQuote, active: isInside(snapshot, nodes.blockquote), enabled: can(toggleBlockquote()), action: () => run(toggleBlockquote()) },
        { label: t.table, icon: TableIcon, active: inTable, enabled: can(insertTable()), action: () => run(insertTable()) },
        { label: t.rule, icon: Minus, active: false, enabled: can(insertHorizontalRule()), action: () => run(insertHorizontalRule()) },
      ],
      [
        { label: t.undo, keys: `${mod}+Z`, icon: Undo2, active: false, enabled: undoDepth(snapshot) > 0, action: () => run(undo) },
        { label: t.redo, keys: isMac ? '⇧⌘Z' : 'Ctrl+Y', icon: Redo2, active: false, enabled: redoDepth(snapshot) > 0, action: () => run(redo) },
      ],
    ];
  });

  const tableTools = $derived([
    { label: i18n.t.posts.editor.rowAbove, icon: Rows2PlusTop, command: addRowBefore },
    { label: i18n.t.posts.editor.rowBelow, icon: Rows2PlusBottom, command: addRowAfter },
    { label: i18n.t.posts.editor.columnLeft, icon: Columns2PlusLeft, command: addColumnBefore },
    { label: i18n.t.posts.editor.columnRight, icon: Columns2PlusRight, command: addColumnAfter },
  ]);

  const alignOptions = $derived<{ value: CellAlign; label: string; icon: typeof Bold }[]>([
    { value: 'left', label: i18n.t.posts.editor.alignLeft, icon: TextAlignStart },
    { value: 'center', label: i18n.t.posts.editor.alignCenter, icon: TextAlignCenter },
    { value: 'right', label: i18n.t.posts.editor.alignRight, icon: TextAlignEnd },
  ]);

  function openLink() {
    if (!view) return;
    const st = view.state;
    linkExisting = linkAt(st);
    linkUrl = linkExisting?.href ?? '';
    linkNeedsText = !linkExisting && st.selection.empty;
    linkText = '';
    linkError = '';
    linkOpen = true;
  }

  function applyLink(event: SubmitEvent) {
    event.preventDefault();
    if (linkIsDocument) {
      linkOpen = false;
      return;
    }
    const href = linkHref(linkUrl);
    if (!href) {
      linkError = i18n.t.posts.editor.linkInvalid;
      return;
    }
    linkOpen = false;
    run(setLink(href, linkText));
  }

  function unlink() {
    linkOpen = false;
    run(removeLink());
  }

  /** Inserta una imagen, documento o video en su propio párrafo, en la vista que esté abierta. */
  function insert(markdown: string) {
    if (visual && view) {
      run(insertMarkdownBlock(markdown));
      return;
    }
    if (preview || !source) {
      // Sin cursor en el texto (vista previa abierta), va al final.
      preview = false;
      const spacer = !value || value.endsWith('\n\n') ? '' : value.endsWith('\n') ? '\n' : '\n\n';
      emit(`${value}${spacer}${markdown}\n\n`);
      return;
    }
    source.insert(markdown);
  }

  function clean(text: string): string {
    return text.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '');
  }

  export function insertImage(item: MediaItem) {
    insert(`![${clean(item.originalName)}](media:${item.key})`);
  }

  export function insertDocument(item: MediaItem) {
    insert(`[${clean(item.originalName)} (${documentLabel(item.originalName, formatBytes(item.size))})](media:${item.key})`);
  }

  function insertVideo(event: SubmitEvent) {
    event.preventDefault();
    const videoId = youtubeId(videoUrl);
    if (!videoId) {
      videoError = i18n.t.posts.videoInvalid;
      return;
    }
    videoOpen = false;
    insert(`![${videoTitle.trim().replace(/[[\]]/g, '') || i18n.t.posts.videoFallback}](youtube:${videoId})`);
  }

  function focusEditor() {
    if (visual) view?.focus();
  }

  /** Pone el cursor en el editor (visual o Markdown), p. ej. al abrirlo a pantalla completa. */
  export function focus() {
    if (visual) view?.focus();
    else document.getElementById(id)?.focus();
  }

  const previewHtml = $derived(
    preview ? renderMarkdown(value, { mediaUrl, videoFallbackTitle: i18n.t.posts.videoFallback }) : '',
  );
  const blockOptions: Exclude<BlockKind, 'other'>[] = ['paragraph', ...HEADING_LEVELS.map((l) => `heading${l}` as const), 'code'];

  function blockLabel(option: Exclude<BlockKind, 'other'>): string {
    const t = i18n.t.posts.editor;
    if (option === 'paragraph') return t.paragraph;
    if (option === 'code') return t.code;
    return t.heading(Number(option.slice(-1)));
  }
</script>

<div class={{ field: true, page }}>
  {#snippet modes()}
    <div class="modes" role="group" aria-label={i18n.t.posts.editor.modes}>
      <button type="button" class={{ on: visual }} aria-pressed={visual} onclick={() => setMode('visual')}>
        {i18n.t.posts.editor.visual}
      </button>
      <button type="button" class={{ on: !visual }} aria-pressed={!visual} onclick={() => setMode('markdown')}>
        {i18n.t.posts.editor.markdown}
      </button>
    </div>
  {/snippet}
  <!-- En modo hoja no hay fila de título: todo va en la barra, y la etiqueta queda
       solo para lectores de pantalla. -->
  <div class={{ row: true, head: true, 'visually-hidden': page }}>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <label id={labelId} for={visual ? undefined : id} class="grow" onclick={focusEditor}>{i18n.t.posts.fields.content}</label>
    {#if !page}{@render modes()}{/if}
  </div>

  {#if blocked}<div class="alert info" role="status">{i18n.t.posts.editor.unsupported}</div>{/if}

  <div class={{ box: true, invalid }}>
    <div class="toolbar-row">
    {#if page}<div class="lead">{@render leading?.()}</div>{/if}
    <div class="toolbar" role="toolbar" aria-label={i18n.t.posts.editor.toolbar}>
      {#if visual && snapshot}
        <select
          class="block"
          aria-label={i18n.t.posts.editor.blockType}
          value={kind}
          disabled={inTable}
          onchange={(event) => {
            const option = blockOptions.find((o) => o === event.currentTarget.value);
            if (option) run(setBlock(option));
          }}
        >
          {#each blockOptions as option (option)}<option value={option}>{blockLabel(option)}</option>{/each}
          {#if kind === 'other'}<option value="other" disabled>{otherLabel}</option>{/if}
        </select>
        {#each tools as group, index (index)}
          <span class="sep" aria-hidden="true"></span>
          {#each group as tool (tool.label)}
            <button
              type="button"
              class={{ tool: true, active: tool.active }}
              title={tool.keys ? i18n.t.posts.editor.shortcut(tool.label, tool.keys) : tool.label}
              aria-label={tool.label}
              aria-pressed={tool.active}
              disabled={!tool.enabled}
              onmousedown={(event) => event.preventDefault()}
              onclick={tool.action}
            >
              <tool.icon size={16} />
            </button>
          {/each}
        {/each}
      {/if}
      <!-- En modo hoja los botones de insertar son iconos, para que todo quepa en una fila. -->
      <span class={page ? 'sep' : 'grow'} aria-hidden="true"></span>
      <button
        type="button"
        class={page ? 'tool' : 'btn small'}
        title={page ? i18n.t.posts.insertImage : undefined}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => onpickmedia('IMAGE')}
      >
        <ImageIcon size={page ? 16 : 14} />
        <span class={{ 'visually-hidden': page }}>{i18n.t.posts.insertImage}</span>
      </button>
      <button
        type="button"
        class={page ? 'tool' : 'btn small'}
        title={page ? i18n.t.posts.insertDocument : undefined}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => onpickmedia('DOCUMENT')}
      >
        <FileText size={page ? 16 : 14} />
        <span class={{ 'visually-hidden': page }}>{i18n.t.posts.insertDocument}</span>
      </button>
      <button
        type="button"
        class={page ? 'tool' : 'btn small'}
        title={page ? i18n.t.posts.insertVideo : undefined}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => {
          videoUrl = '';
          videoTitle = '';
          videoError = '';
          videoOpen = true;
        }}
      >
        <Video size={page ? 16 : 14} />
        <span class={{ 'visually-hidden': page }}>{i18n.t.posts.insertVideo}</span>
      </button>
      {#if !visual}
        <button type="button" class="btn small" aria-pressed={preview} onclick={() => (preview = !preview)}>
          {preview ? i18n.t.posts.write : i18n.t.posts.preview}
        </button>
      {/if}
    </div>
    {#if page}<div class="trail">{@render modes()}{@render trailing?.()}</div>{/if}
    </div>

    {#if visual && image}
      <div class="context-bar">
        {@render imageField(
          'alt',
          imageType === 'video' ? i18n.t.posts.editor.videoTitle : i18n.t.posts.editor.imageAlt,
          imageType === 'video' ? i18n.t.posts.videoFallback : i18n.t.posts.editor.imageAltHint,
        )}
        {#if imageType === 'media'}
          {@render imageField('title', i18n.t.posts.editor.caption, i18n.t.posts.editor.captionHint)}
        {/if}
        <button type="button" class="btn small danger" onclick={() => run(deleteSelection)}>{i18n.t.posts.editor.removeMedia}</button>
      </div>
    {:else if visual && inTable}
      <div class="context-bar" role="toolbar" aria-label={i18n.t.posts.editor.tableTools}>
        {#each tableTools as tool (tool.label)}
          <button
            type="button"
            class="tool"
            title={tool.label}
            aria-label={tool.label}
            disabled={!can(tool.command)}
            onmousedown={(event) => event.preventDefault()}
            onclick={() => run(tool.command)}><tool.icon size={16} /></button
          >
        {/each}
        <span class="sep" aria-hidden="true"></span>
        {#each alignOptions as option (option.value)}
          <button
            type="button"
            class={{ tool: true, active: align === option.value }}
            title={option.label}
            aria-label={option.label}
            aria-pressed={align === option.value}
            onmousedown={(event) => event.preventDefault()}
            onclick={() => run(setColumnAlign(option.value))}><option.icon size={16} /></button
          >
        {/each}
        <span class="grow"></span>
        <button type="button" class="btn small danger" disabled={!can(deleteRow)} onmousedown={(event) => event.preventDefault()} onclick={() => run(deleteRow)}>{i18n.t.posts.editor.deleteRow}</button>
        <button type="button" class="btn small danger" disabled={!can(deleteColumn)} onmousedown={(event) => event.preventDefault()} onclick={() => run(deleteColumn)}>{i18n.t.posts.editor.deleteColumn}</button>
        <button type="button" class="btn small danger" onmousedown={(event) => event.preventDefault()} onclick={() => run(deleteTable)}>{i18n.t.posts.editor.deleteTable}</button>
      </div>
    {/if}

    {#if visual}
      <div class="visual" bind:this={host}></div>
    {:else if preview}
      <!-- renderMarkdown usa html:false y solo admite media: y youtube: como recursos. -->
      <div class="preview">{@html previewHtml}</div>
    {:else}
      <MarkdownSource bind:this={source} {id} {value} {invalid} oninput={emit} />
    {/if}
  </div>
</div>

<Dialog bind:open={videoOpen} title={i18n.t.posts.insertVideo}>
  <form id="{uid}-video" onsubmit={insertVideo}>
    <div class="field">
      <label for="{uid}-video-url">{i18n.t.posts.videoPrompt}</label>
      <input id="{uid}-video-url" bind:value={videoUrl} placeholder="https://www.youtube.com/watch?v=…" />
    </div>
    <div class="field">
      <label for="{uid}-video-title">{i18n.t.posts.videoTitle}</label>
      <input id="{uid}-video-title" bind:value={videoTitle} />
    </div>
    {#if videoError}<div class="alert error" role="alert">{videoError}</div>{/if}
  </form>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (videoOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="submit" form="{uid}-video" class="btn primary">{i18n.t.app.confirm}</button>
  {/snippet}
</Dialog>

<Dialog bind:open={linkOpen} title={i18n.t.posts.editor.linkTitle}>
  <form id={linkFormId} onsubmit={applyLink}>
    {#if linkIsDocument}
      <p>{i18n.t.posts.editor.linkDocument}</p>
    {:else}
      <div class="field">
        <label for="{uid}-link-url">{i18n.t.posts.editor.linkUrl}</label>
        <input
          id="{uid}-link-url"
          bind:value={linkUrl}
          placeholder="https://example.com"
          autocomplete="url"
          aria-invalid={linkError !== ''}
        />
      </div>
      {#if linkNeedsText}
        <div class="field">
          <label for="{uid}-link-text">{i18n.t.posts.editor.linkText}</label>
          <input id="{uid}-link-text" bind:value={linkText} />
        </div>
      {/if}
      {#if linkError}<div class="alert error" role="alert">{linkError}</div>{/if}
    {/if}
  </form>
  {#snippet actions()}
    {#if linkExisting}
      <button type="button" class="btn danger" onclick={unlink}>{i18n.t.posts.editor.linkRemove}</button>
      <span class="grow"></span>
    {/if}
    <button type="button" class="btn" onclick={() => (linkOpen = false)}>{i18n.t.app.cancel}</button>
    {#if !linkIsDocument}
      <button type="submit" form={linkFormId} class="btn primary">{i18n.t.posts.editor.linkApply}</button>
    {/if}
  {/snippet}
</Dialog>

{#snippet imageField(name: 'alt' | 'title', label: string, hint: string)}
  <label for="{uid}-{name}">{label}</label>
  <input
    id="{uid}-{name}"
    value={String(image?.attrs[name] ?? '')}
    maxlength="300"
    placeholder={hint}
    oninput={(event) => {
      // Sin corchetes ni comillas: romperían la sintaxis de la imagen.
      const value = event.currentTarget.value.replace(name === 'alt' ? /[[\]]/g : /"/g, '');
      run(setImageAttr(name, value), false);
    }}
    onkeydown={(event) => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        view?.focus();
      }
    }}
  />
{/snippet}

<style>
  .head {
    gap: 0.5rem;
    margin-bottom: 0.35rem;
  }
  .head label {
    margin: 0;
  }
  .modes {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: 6px;
    overflow: hidden;
  }
  .modes button {
    border: 0;
    background: var(--surface);
    padding: 0.2rem 0.7rem;
    font-size: 0.85rem;
    color: var(--muted);
    cursor: pointer;
  }
  .modes button + button {
    border-left: 1px solid var(--border);
  }
  .modes button:hover {
    color: var(--text);
  }
  .modes button.on {
    background: var(--primary-soft);
    color: var(--primary-text);
    font-weight: 600;
  }
  /* Sin modo hoja, la fila de la barra no existe como caja: la barra es la de siempre. */
  .toolbar-row {
    display: contents;
  }
  /* Modo hoja (editor a pantalla completa): una sola barra fija arriba, a todo el
     ancho, con cerrar y título a la izquierda, el formato y guardar a la derecha;
     debajo, el texto en una hoja centrada. */
  .page {
    margin: 0;
  }
  .page .box {
    border: 0;
    border-radius: 0;
    background: none;
  }
  .page .toolbar-row {
    position: sticky;
    top: 0;
    z-index: 2;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    grid-template-areas: 'lead tools trail';
    align-items: center;
    gap: 0.35rem 1rem;
    min-height: var(--header-height);
    padding: 0.4rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .lead,
  .trail {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
  }
  .lead {
    grid-area: lead;
  }
  .trail {
    grid-area: trail;
    justify-content: flex-end;
  }
  .page .toolbar {
    grid-area: tools;
    position: static;
    flex-wrap: nowrap;
    padding: 0;
    border: 0;
    background: none;
  }
  /* Si no cabe en una fila, las herramientas bajan enteras a una segunda. */
  @media (max-width: 1180px) {
    .page .toolbar-row {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        'lead trail'
        'tools tools';
    }
    .page .toolbar {
      flex-wrap: wrap;
      justify-content: center;
    }
  }
  .page .box > :not(.toolbar-row),
  .page > .alert {
    max-width: 900px;
    margin-inline: auto;
  }
  .page .context-bar {
    margin-top: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  .page .visual,
  .page .preview,
  .page .box > :global(.source) {
    margin-block: 1.5rem 2rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    box-shadow: var(--shadow);
  }
  .page .preview,
  .page .visual :global(.pm-content),
  .page :global(.layer) {
    min-height: calc(100dvh - 8rem);
  }
  .page .preview,
  .page .visual :global(.pm-content) {
    padding: 2.5rem 3rem;
    font-size: 1.05rem;
  }
  @media (max-width: 640px) {
    .page .toolbar-row {
      padding: 0.35rem 0.5rem;
    }
    .page .toolbar {
      justify-content: flex-start;
    }
    .page .visual,
    .page .preview,
    .page .box > :global(.source) {
      margin: 0.5rem;
    }
    .page .preview,
    .page .visual :global(.pm-content) {
      padding: 1.25rem;
    }
  }
  .box {
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
  }
  .box:focus-within {
    border-color: var(--muted);
  }
  .box.invalid {
    border-color: var(--danger);
  }
  .toolbar {
    position: sticky;
    top: var(--header-height);
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem;
    padding: 0.35rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    border-radius: 6px 6px 0 0;
  }
  .block {
    width: auto;
    padding: 0.2rem 0.4rem;
    font-size: 0.85rem;
  }
  .sep {
    width: 1px;
    align-self: stretch;
    margin: 0.2rem 0.25rem;
    background: var(--border);
  }
  .tool {
    display: inline-grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }
  .tool:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  .tool.active {
    background: var(--primary-soft);
    color: var(--primary-text);
  }
  .tool:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .tool:focus-visible,
  .modes button:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
  .context-bar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0.6rem;
    border-bottom: 1px solid var(--border);
    background: var(--bg);
  }
  .context-bar label {
    margin: 0;
    font-size: 0.85rem;
    white-space: nowrap;
  }
  .context-bar input {
    padding: 0.2rem 0.5rem;
  }
  .preview,
  .visual :global(.pm-content) {
    min-height: 320px;
    padding: 0.75rem 1rem;
    font-size: 1rem;
    line-height: 1.6;
  }
  .visual :global(.pm-content) {
    outline: none;
  }
  /* El contenido se ve parecido al del sitio. */
  .preview :global(:first-child),
  .visual :global(.pm-content > :first-child) {
    margin-top: 0;
  }
  .preview :global(img),
  .visual :global(.pm-image img) {
    max-width: 100%;
    border-radius: 0.5rem;
  }
  .preview :global(iframe) {
    aspect-ratio: 16 / 9;
    width: 100%;
    border: 0;
  }
  .preview :global(blockquote),
  .visual :global(blockquote) {
    margin-inline: 0;
    padding-inline-start: 1rem;
    border-inline-start: 4px solid var(--border);
    color: var(--muted);
  }
  .preview :global(pre),
  .visual :global(pre) {
    padding: 0.75rem 1rem;
    border-radius: 0.5rem;
    background: var(--bg);
    font-size: 0.9rem;
    overflow-x: auto;
  }
  .preview :global(code),
  .visual :global(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.9em;
  }
  .preview :global(pre code),
  .visual :global(pre code) {
    font-size: inherit;
  }
  .visual :global(:not(pre) > code) {
    padding: 0.1em 0.3em;
    border-radius: 4px;
    background: var(--hover);
  }
  /* Lista compacta: igual que en el sitio, sin espacio de párrafo entre elementos. */
  .visual :global([data-tight='true'] > li > p) {
    margin: 0.15rem 0;
  }
  .visual :global(li > p:first-child) {
    margin-top: 0;
  }
  /* Tablas: como en el sitio, con encabezado y desplazamiento horizontal si no caben. */
  .preview :global(table),
  .visual :global(table) {
    width: 100%;
    margin: 1rem 0;
    border-collapse: collapse;
    font-size: 0.95rem;
  }
  .visual :global(.tableWrapper) {
    margin: 1rem 0;
  }
  .visual :global(.tableWrapper table) {
    margin: 0;
  }
  .preview :global(th),
  .preview :global(td),
  .visual :global(th),
  .visual :global(td) {
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }
  /* Sin el estilo de los listados del panel (mayúsculas, gris): aquí es contenido. */
  .preview :global(th),
  .visual :global(th) {
    background: var(--bg);
    color: var(--text);
    font-size: inherit;
    font-weight: 600;
    letter-spacing: normal;
    text-transform: none;
  }
  .visual :global(td),
  .visual :global(th) {
    min-width: 4rem;
  }
  .visual :global(.selectedCell::after) {
    background: color-mix(in oklab, var(--primary) 18%, transparent);
  }
  .preview :global(figure) {
    margin: 1.25rem 0;
  }
  .preview :global(figcaption),
  .visual :global(.pm-caption) {
    display: block;
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.9rem;
    text-align: center;
  }
  .visual :global(hr) {
    border: 0;
    border-top: 2px solid var(--border);
    margin: 1.5rem 0;
  }
  .visual :global(hr.ProseMirror-selectednode),
  .visual :global(.ProseMirror-selectednode) {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
    border-radius: 0.5rem;
  }
  .visual :global(a) {
    color: var(--primary-text);
    cursor: text;
  }
  .visual :global(a.document) {
    padding: 0.05em 0.45em;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--bg);
    text-decoration: none;
  }
  /* Icono según el tipo de documento (PDF, Word, Excel, PowerPoint). Sale de la extensión
     de la dirección: el Markdown y el HTML publicados no cambian. */
  .visual :global(a.document[data-href]::before),
  .preview :global(a:is([href$='.pdf' i], [href$='.docx' i], [href$='.xlsx' i], [href$='.pptx' i])::before) {
    content: '';
    display: inline-block;
    width: 1.05em;
    height: 1.05em;
    margin-inline-end: 0.3em;
    vertical-align: -0.15em;
    background: var(--doc-color);
    mask: var(--doc-icon) center / contain no-repeat;
  }
  .visual :global(a.document[data-href$='.pdf' i]),
  .preview :global(a[href$='.pdf' i]) {
    --doc-color: light-dark(#dc2626, #f87171);
    --doc-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/%3E%3Cpath d='M14 2v5a1 1 0 0 0 1 1h5'/%3E%3Cpath d='M10 9H8'/%3E%3Cpath d='M16 13H8'/%3E%3Cpath d='M16 17H8'/%3E%3C/svg%3E");
  }
  .visual :global(a.document[data-href$='.docx' i]),
  .preview :global(a[href$='.docx' i]) {
    --doc-color: light-dark(#2563eb, #60a5fa);
    --doc-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/%3E%3Cpath d='M14 2v5a1 1 0 0 0 1 1h5'/%3E%3Cpath d='M10 9H8'/%3E%3Cpath d='M16 13H8'/%3E%3Cpath d='M16 17H8'/%3E%3C/svg%3E");
  }
  .visual :global(a.document[data-href$='.xlsx' i]),
  .preview :global(a[href$='.xlsx' i]) {
    --doc-color: light-dark(#16a34a, #4ade80);
    --doc-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/%3E%3Cpath d='M14 2v5a1 1 0 0 0 1 1h5'/%3E%3Cpath d='M8 13h2'/%3E%3Cpath d='M14 13h2'/%3E%3Cpath d='M8 17h2'/%3E%3Cpath d='M14 17h2'/%3E%3C/svg%3E");
  }
  .visual :global(a.document[data-href$='.pptx' i]),
  .preview :global(a[href$='.pptx' i]) {
    --doc-color: light-dark(#ea580c, #fb923c);
    --doc-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 3h20'/%3E%3Cpath d='M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3'/%3E%3Cpath d='m7 21 5-5 5 5'/%3E%3C/svg%3E");
  }
  .visual :global(.pm-placeholder::before) {
    content: attr(data-placeholder);
    position: absolute;
    color: var(--muted);
    pointer-events: none;
  }
  .visual :global(.pm-image) {
    display: inline-block;
    max-width: 100%;
    vertical-align: top;
    cursor: pointer;
  }
  .visual :global(.pm-image img) {
    display: block;
  }
  .visual :global(.pm-image[data-kind='video']) {
    position: relative;
    width: min(100%, 560px);
    overflow: hidden;
    border-radius: 0.5rem;
    background: #000;
  }
  .visual :global(.pm-video-thumb) {
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    border-radius: 0 !important;
    opacity: 0.85;
  }
  .visual :global(.pm-video-play) {
    position: absolute;
    inset: 50% auto auto 50%;
    width: 64px;
    height: 44px;
    transform: translate(-50%, -50%);
    border-radius: 12px;
    background: rgb(0 0 0 / 0.7);
  }
  .visual :global(.pm-video-play::after) {
    content: '';
    position: absolute;
    inset: 50% auto auto 54%;
    transform: translate(-50%, -50%);
    border-block: 9px solid transparent;
    border-inline-start: 15px solid #fff;
  }
  .visual :global(.pm-video-title) {
    position: absolute;
    inset: auto 0 0 0;
    padding: 1.5rem 0.75rem 0.5rem;
    background: linear-gradient(transparent, rgb(0 0 0 / 0.75));
    color: #fff;
    font-size: 0.9rem;
    font-weight: 500;
  }
  .visual :global(.pm-image-note) {
    display: inline-block;
    padding: 0.35rem 0.6rem;
    border: 1px dashed var(--warning-border);
    border-radius: 6px;
    background: var(--warning-bg);
    color: var(--warning);
    font-size: 0.85rem;
  }
</style>
