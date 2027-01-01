<script lang="ts">
  // Markdown con colores y números de línea, sin desplazamiento propio: crece con el
  // contenido. Detrás del textarea (con la letra transparente) va un <pre> con el mismo
  // texto coloreado; los dos comparten fuente, tamaño, interlineado, relleno y borde, así
  // cada letra cae en el mismo lugar. El <pre> define el alto (con una línea de sobra, para
  // que al escribir al final el textarea no llegue a desplazarse por dentro) y el textarea
  // lo ocupa entero. A la izquierda, los números de línea.
  import { highlightMarkdown } from '#lib/editor/highlight.ts';

  let {
    id,
    value,
    oninput,
    invalid = false,
  }: { id: string; value: string; oninput: (value: string) => void; invalid?: boolean } = $props();

  let textarea: HTMLTextAreaElement | undefined = $state();
  const lines = $derived(highlightMarkdown(value));

  // Si alguna vez se desplaza por dentro (al pegar mucho texto de golpe), los colores
  // quedarían corridos: el textarea siempre mide lo mismo que el texto, así que vuelve arriba.
  $effect(() => {
    void lines;
    if (textarea) textarea.scrollTop = 0;
  });

  // Cada línea del texto es un bloque con su número en el margen (un ::before, así no
  // cuenta como texto). Si la línea se parte por el ancho, la continuación queda sin
  // número: es la misma línea. El margen mide lo que el número más largo.
  const digits = $derived(Math.max(2, String(lines.length).length));
  /** Línea del cursor, resaltada en el margen; -1 sin foco. */
  let current = $state(-1);

  function track() {
    const el = textarea;
    if (!el) return;
    current = el.value.slice(0, el.selectionStart).split('\n').length - 1;
  }

  /** Una línea vacía no tendría alto como bloque: lleva un espacio de ancho cero. */
  const EMPTY = '\u200b';

  /**
   * Inserta `markdown` en su propio párrafo, en el cursor. Usa `setRangeText`, así
   * Ctrl+Z del navegador también lo deshace.
   */
  export function insert(markdown: string) {
    const el = textarea;
    if (!el) return;
    const text = el.value;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = text.slice(0, start);
    const spacer = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const blankAfter = text.slice(end).match(/^\n*/)?.[0].length ?? 0;
    el.focus();
    el.setRangeText(`${spacer}${markdown}\n\n`, start, end + blankAfter, 'end');
    oninput(el.value);
    track();
  }
</script>

<div class={{ source: true, invalid }} style:--gutter="{digits}ch">
  <div class="gutter" aria-hidden="true"></div>
  <pre aria-hidden="true" class="layer">{#each lines as line, i (i)}<span class={{ line: true, current: i === current }} data-n={i + 1}
        >{#each line as token, j (j)}<span class="t-{token.kind}">{token.text}</span>{/each}{#if !line.length}{EMPTY}{/if}</span
      >{/each}<span class="line">{EMPTY}</span></pre>
  <textarea
    bind:this={textarea}
    {id}
    class="layer"
    {value}
    aria-invalid={invalid}
    spellcheck="false"
    autocapitalize="off"
    autocomplete="off"
    oninput={(event) => {
      oninput(event.currentTarget.value);
      track();
    }}
    onkeyup={track}
    onclick={track}
    onfocus={track}
    onblur={() => (current = -1)}
  ></textarea>
</div>

<style>
  .source {
    /* minmax(0, 1fr): sin eso, una línea larga sin espacios (una URL) ensancha la celda. */
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-radius: 0 0 6px 6px;
    background: var(--surface);
    --code: light-dark(#9333ea, #c084fc);
    --media: var(--success);
  }
  .gutter {
    position: absolute;
    inset-block: 0;
    left: 0;
    width: calc(var(--gutter) + 0.75rem);
    border-right: 1px solid var(--border);
    border-bottom-left-radius: 6px;
    background: var(--bg);
    pointer-events: none;
  }
  /* Mismas medidas para los dos: si cambian en uno, cambian en el otro. */
  .layer {
    grid-area: 1 / 1;
    box-sizing: border-box;
    width: 100%;
    min-height: max(360px, calc(100dvh - 18rem));
    margin: 0;
    padding: 0.6rem 0.75rem 0.6rem calc(var(--gutter) + 1.5rem);
    border: 0;
    border-radius: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.9rem;
    line-height: 1.6;
    letter-spacing: normal;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 4;
  }
  pre.layer {
    position: relative;
    pointer-events: none;
    color: var(--text);
  }
  textarea.layer {
    position: relative;
    resize: none;
    overflow: hidden;
    background: transparent;
    color: transparent;
    caret-color: var(--text);
  }
  textarea.layer:focus {
    outline: none;
  }
  textarea.layer::selection {
    background: color-mix(in oklab, var(--primary) 30%, transparent);
  }
  .line {
    position: relative;
    display: block;
  }
  .line::before {
    content: attr(data-n);
    position: absolute;
    right: 100%;
    margin-right: 1.125rem;
    color: var(--muted);
    white-space: nowrap;
    overflow-wrap: normal;
  }
  .line.current::before {
    color: var(--text);
  }
  /* Solo colores, nunca grosor ni tamaño: cada letra tiene que caer donde la del textarea. */
  .t-marker,
  .t-rule {
    color: var(--primary-text);
  }
  .t-heading {
    color: var(--primary-text);
  }
  .t-punct,
  .t-escape {
    color: var(--muted);
  }
  .t-url {
    color: var(--info);
  }
  .t-media {
    color: var(--media);
  }
  .t-code {
    color: var(--code);
  }
</style>
