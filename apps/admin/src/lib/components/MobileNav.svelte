<script lang="ts" module>
  import type { Component } from 'svelte';

  export type MobileNavItem = { href: string; label: string; icon: Component; active: boolean };
</script>

<script lang="ts">
  import Menu from '@lucide/svelte/icons/menu';
  import { i18n } from '#lib/i18n.svelte.ts';
  import Sheet from './Sheet.svelte';

  /**
   * Menú principal en pantallas estrechas: un botón en la cabecera que abre el menú
   * en un panel desde la izquierda. En pantallas anchas el botón no se ve, porque
   * ahí está la barra lateral. `path` es la ruta actual: al cambiar, el menú se cierra.
   */
  let { title, items, path }: { title: string; items: MobileNavItem[]; path: string } = $props();

  let open = $state(false);

  // Se cierra al cambiar de página, también con «atrás» del navegador.
  $effect(() => {
    void path;
    open = false;
  });

  // Y al pasar a pantalla ancha, donde ya se ve la barra lateral.
  $effect(() => {
    const wide = window.matchMedia('(min-width: 761px)');
    const onchange = () => {
      if (wide.matches) open = false;
    };
    wide.addEventListener('change', onchange);
    return () => wide.removeEventListener('change', onchange);
  });
</script>

<button
  type="button"
  class="btn icon-only menu-button"
  aria-label={i18n.t.nav.openMenu}
  title={i18n.t.nav.openMenu}
  aria-haspopup="dialog"
  aria-expanded={open}
  onclick={() => (open = true)}
>
  <Menu size={20} />
</button>

<Sheet bind:open {title} side="left">
  <nav class="menu" aria-label={i18n.t.nav.menu}>
    {#each items as item (item.href)}
      <!-- Un clic en la página actual no cambia `path`, así que el enlace también cierra. -->
      <a href={item.href} class={{ active: item.active }} aria-current={item.active ? 'page' : undefined} onclick={() => (open = false)}>
        <item.icon size={18} />
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</Sheet>

<style>
  .menu-button {
    border-color: transparent;
    margin-left: -0.4rem;
    flex-shrink: 0;
  }
  @media (min-width: 761px) {
    .menu-button {
      display: none;
    }
  }
  .menu {
    display: grid;
    gap: 0.15rem;
  }
  .menu a {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.7rem 0.75rem;
    border-radius: var(--radius-sm);
    color: var(--muted);
    font-weight: 500;
    text-decoration: none;
  }
  .menu a :global(svg) {
    flex-shrink: 0;
  }
  .menu a:hover {
    background: var(--hover);
    color: var(--text);
  }
  .menu a.active {
    background: var(--primary-soft);
    color: var(--text);
    font-weight: 600;
  }
  .menu a.active :global(svg) {
    color: var(--primary-text);
  }
</style>
