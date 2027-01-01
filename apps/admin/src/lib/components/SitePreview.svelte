<script lang="ts">
  import '@fontsource-variable/newsreader/opsz.css';
  import '@fontsource-variable/newsreader/opsz-italic.css';
  import type { Locale } from '@repo/shared/locales';
  import Languages from '@lucide/svelte/icons/languages';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { themeVariables } from '@repo/shared/colors';
  import { DEFAULT_SETTINGS } from '@repo/shared/schemas';

  /**
   * Réplica de la cabecera y la entrada de la portada del sitio (apps/web), con sus
   * colores calculados igual. Si cambia el diseño del sitio, esto debe seguirlo.
   */
  let {
    name,
    tagline,
    badge,
    logoUrl,
    colorPrimary,
    colorAccent,
    locales,
    locale,
    sections,
  }: {
    name: string;
    tagline: string;
    badge: string;
    logoUrl: string | null;
    colorPrimary: string;
    colorAccent: string;
    locales: Locale[];
    locale: Locale;
    /** Nombres de las secciones en el idioma mostrado, en orden. */
    sections: string[];
  } = $props();

  // Mientras se escribe un color puede no ser válido: se usa el de siempre.
  const hex = (value: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
  const theme = $derived(
    themeVariables(hex(colorPrimary, DEFAULT_SETTINGS.colorPrimary), hex(colorAccent, DEFAULT_SETTINGS.colorAccent)),
  );
</script>

<div class="site" style={theme}>
  <div class="masthead">
    <span class="brand">
      {#if logoUrl}<img src={logoUrl} alt={name} />{:else}<span class="brand-name">{name}</span>{/if}
    </span>
    {#if locales.length === 2}
      <span class="languages">
        {#each locales as code (code)}<span class={{ current: code === locale }}>{code.toUpperCase()}</span>{/each}
      </span>
    {:else if locales.length > 2}
      <span class="languages menu"><Languages size={15} />{locale.toUpperCase()}<ChevronDown size={13} /></span>
    {/if}
  </div>
  {#if sections.length > 0}
    <div class="nav">
      {#each sections as section, index (index)}<span>{section}</span>{/each}
    </div>
  {/if}
  {#if badge || tagline}
    <div class="intro">
      {#if badge}<p class="kicker">{badge}</p>{/if}
      {#if tagline}<p class="tagline">{tagline}</p>{/if}
    </div>
  {/if}
</div>

<style>
  /* Mismos valores que apps/web/src/styles/global.css, a escala de la tarjeta. */
  .site {
    --paper: #fbf9f4;
    --ink: #1f1c18;
    --muted: #5f5950;
    --rule: #ddd6c9;
    --serif: 'Newsreader Variable', Georgia, serif;
    --sans: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    container-type: inline-size;
    overflow: hidden;
    border: 1px solid var(--border);
    border-top: 4px solid var(--primary);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--serif);
    font-optical-sizing: auto;
  }
  .masthead {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
    min-height: 5rem;
    padding: 0.5rem 1.25rem;
  }
  .brand {
    grid-column: 2;
    justify-self: center;
    min-width: 0;
    text-align: center;
  }
  .brand img {
    display: block;
    max-height: 3rem;
    width: auto;
  }
  .brand-name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 2rem;
    font-weight: 600;
    line-height: 1.05;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  .languages {
    grid-column: 3;
    justify-self: end;
    display: flex;
    align-items: center;
    font-family: var(--sans);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .languages > span {
    padding: 0.3rem 0.65rem;
  }
  .languages > span + span {
    border-inline-start: 1px solid var(--rule);
  }
  .languages .current {
    color: var(--ink);
    text-decoration: underline 2px var(--primary);
    text-underline-offset: 0.45em;
  }
  .languages.menu {
    gap: 0.35rem;
    padding: 0.35rem 0.6rem;
    border: 1px solid var(--rule);
    border-radius: 2px;
    color: var(--ink);
  }
  .nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    column-gap: 0.5rem;
    padding-inline: 1rem;
    border-block: 1px solid var(--ink);
  }
  .nav span {
    padding: 0.7rem 0.6rem;
    font-family: var(--sans);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .intro {
    padding: 1.75rem 1.25rem 2rem;
    text-align: center;
  }
  .kicker {
    margin: 0 0 0.6rem;
    font-family: var(--sans);
    font-size: 0.75rem;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  .tagline {
    max-width: 34ch;
    margin: 0 auto;
    font-size: 1.5rem;
    font-style: italic;
    line-height: 1.35;
    text-wrap: balance;
  }
  /* Como el sitio en móvil: nombre a la izquierda y secciones en una fila. */
  @container (max-width: 40rem) {
    .masthead {
      grid-template-columns: 1fr auto;
      min-height: 3.75rem;
    }
    .brand {
      grid-column: 1;
      justify-self: start;
      text-align: start;
    }
    .brand img {
      max-height: 2.25rem;
    }
    .brand-name {
      font-size: 1.3rem;
      line-height: 1.1;
    }
    .languages {
      grid-column: 2;
    }
    .nav {
      flex-wrap: nowrap;
      justify-content: flex-start;
      overflow: hidden;
      mask-image: linear-gradient(to right, #000 calc(100% - 2rem), transparent);
    }
    .tagline {
      font-size: 1.3rem;
    }
  }
</style>
