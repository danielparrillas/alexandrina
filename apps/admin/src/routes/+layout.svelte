<script lang="ts">
  import '../app.css';
  import FileText from '@lucide/svelte/icons/file-text';
  import FolderTree from '@lucide/svelte/icons/folder-tree';
  import House from '@lucide/svelte/icons/house';
  import Info from '@lucide/svelte/icons/info';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Images from '@lucide/svelte/icons/images';
  import LogOut from '@lucide/svelte/icons/log-out';
  import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
  import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
  import Settings from '@lucide/svelte/icons/settings';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import Users from '@lucide/svelte/icons/users';
  import { LOCALE_CODES } from '@repo/shared/locales';
  import type { Component, Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { mediaUrl, setUnauthorizedHandler } from '#lib/api.ts';
  import { brandMarkUrl } from '#lib/brand-mark.ts';
  import { isFocusRoute } from '#lib/focus-mode.ts';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { preferences } from '#lib/preferences.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';
  import MobileNav from '#lib/components/MobileNav.svelte';
  import Toaster from '#lib/components/Toaster.svelte';

  let { children }: { children: Snippet } = $props();

  const PUBLIC_PATHS = ['/login'];
  const isPublic = $derived(PUBLIC_PATHS.includes(page.url.pathname));

  type NavItem = { href: string; label: () => string; icon: Component; adminOnly?: boolean };
  const nav: NavItem[] = [
    { href: '/dashboard', label: () => i18n.t.nav.dashboard, icon: House },
    { href: '/posts', label: () => i18n.t.nav.posts, icon: FileText },
    { href: '/media', label: () => i18n.t.nav.media, icon: Images },
    { href: '/sections', label: () => i18n.t.nav.sections, icon: FolderTree, adminOnly: true },
    { href: '/about', label: () => i18n.t.nav.about, icon: Info, adminOnly: true },
    { href: '/users', label: () => i18n.t.nav.users, icon: Users, adminOnly: true },
    { href: '/settings', label: () => i18n.t.nav.settings, icon: Settings, adminOnly: true },
  ];

  setUnauthorizedHandler(() => {
    session.expire();
    site.clear();
    goto('/login');
  });

  // Nombre, logo y color del panel salen de la configuración guardada del sitio.
  site.loadSettings();
  session.load().then((user) => {
    if (user) site.refreshStatus();
  });

  // Sin sesión solo se ve /login; con sesión, /login y / llevan a /dashboard.
  $effect(() => {
    if (!session.loaded) return;
    const path = page.url.pathname;
    if (!session.user && !isPublic) goto('/login');
    else if (session.user && (isPublic || path === '/')) goto('/dashboard');
  });

  $effect(() => {
    const primary = site.settings?.colorPrimary;
    if (primary) document.documentElement.style.setProperty('--primary', primary);
  });

  // Sin logo ni favicon propios, el icono del panel toma el color principal del sitio.
  const brandMark = $derived(site.settings?.colorPrimary ? brandMarkUrl(site.settings.colorPrimary) : '/favicon.svg');

  const collapsed = $derived(preferences.sidebarCollapsed);
  const visibleNav = $derived(nav.filter((item) => !item.adminOnly || session.isAdmin));

  // Ruta de navegación: Inicio › sección › página. Sale de la ruta de SvelteKit,
  // así que una página nueva solo necesita su entrada aquí o en `nav`.
  type Crumb = { href: string; label: string };
  const breadcrumbs = $derived.by((): Crumb[] => {
    const home: Crumb = { href: '/dashboard', label: i18n.t.nav.dashboard };
    const route = page.route.id ?? '';
    if (route === '/dashboard') return [home];
    const posts: Crumb = { href: '/posts', label: i18n.t.nav.posts };
    if (route === '/posts/new') return [home, posts, { href: page.url.pathname, label: i18n.t.posts.new }];
    if (route === '/posts/[id]') return [home, posts, { href: page.url.pathname, label: i18n.t.posts.editTitle }];
    const sections: Crumb = { href: '/sections', label: i18n.t.nav.sections };
    if (route === '/sections/new') return [home, sections, { href: page.url.pathname, label: i18n.t.sections.new }];
    if (route === '/sections/[id]') return [home, sections, { href: page.url.pathname, label: i18n.t.sections.edit }];
    if (route === '/preferences') return [home, { href: route, label: i18n.t.nav.preferences }];
    const item = nav.find((entry) => entry.href === route);
    return item ? [home, { href: item.href, label: item.label() }] : [home];
  });

  // Los editores se abren a pantalla completa; «Volver» lleva a la miga anterior.
  const focus = $derived(isFocusRoute(page.route.id));
  const backHref = $derived(breadcrumbs.at(-2)?.href ?? '/dashboard');

  let userMenuOpen = $state(false);
  let userMenu: HTMLDivElement | undefined = $state();
  let avatarFailed = $state(false);

  const initials = $derived(
    (session.user?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join(''),
  );

  // El menú de usuario se cierra al navegar, al hacer clic fuera o con Escape.
  $effect(() => {
    void page.url.pathname;
    userMenuOpen = false;
  });

  function onWindowClick(event: MouseEvent) {
    if (userMenuOpen && userMenu && !userMenu.contains(event.target as Node)) userMenuOpen = false;
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && userMenuOpen) {
      userMenuOpen = false;
      userMenu?.querySelector<HTMLButtonElement>('.user-button')?.focus();
    }
  }

  async function signOut() {
    userMenuOpen = false;
    await session.signOut();
    site.clear();
    goto('/login');
  }

  function isActive(href: string) {
    return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
  }
</script>

<svelte:head>
  <title>{i18n.t.app.documentTitle(site.name)}</title>
  <link rel="icon" href={site.settings?.favicon ? mediaUrl(site.settings.favicon) : brandMark} />
</svelte:head>

<svelte:window onclick={onWindowClick} onkeydown={onWindowKeydown} />

{#snippet languagePicker()}
  <select
    class="language"
    aria-label={i18n.t.language.label}
    value={i18n.locale}
    onchange={(event) => {
      const value = event.currentTarget.value;
      const locale = LOCALE_CODES.find((code) => code === value);
      if (locale) i18n.locale = locale;
    }}
  >
    {#each LOCALE_CODES as code (code)}<option value={code}>{localeName(code)}</option>{/each}
  </select>
{/snippet}

{#if isPublic}
  <div class="public">
    <div class="public-language">{@render languagePicker()}</div>
    {@render children()}
  </div>
{:else if !session.loaded || !session.user}
  <p class="loading muted">{i18n.t.app.loading}</p>
{:else}
  <div class={{ shell: true, collapsed: collapsed && !focus, focus }}>
    <aside hidden={focus}>
      <a class="brand" href="/dashboard" title={collapsed ? i18n.t.app.documentTitle(site.name) : undefined}>
        {#if site.settings?.logo}
          <img src={mediaUrl(site.settings.logo)} alt="" />
        {:else}
          <img src={brandMark} alt="" />
        {/if}
        <span class="label">{i18n.t.app.documentTitle(site.name)}</span>
      </a>
      <nav class="menu" aria-label={i18n.t.nav.menu}>
        {#each visibleNav as item (item.href)}
          <a
            href={item.href}
            class={{ active: isActive(item.href) }}
            aria-current={isActive(item.href) ? 'page' : undefined}
            title={collapsed ? item.label() : undefined}
          >
            <item.icon size={18} />
            <span class="label">{item.label()}</span>
          </a>
        {/each}
      </nav>
      <button
        type="button"
        class="toggle"
        aria-expanded={!collapsed}
        title={collapsed ? i18n.t.nav.expand : undefined}
        onclick={() => (preferences.sidebarCollapsed = !collapsed)}
      >
        {#if collapsed}<PanelLeftOpen size={18} />{:else}<PanelLeftClose size={18} />{/if}
        <span class={collapsed ? 'visually-hidden' : 'label'}>{collapsed ? i18n.t.nav.expand : i18n.t.nav.collapse}</span>
      </button>
    </aside>
    <div class="main">
      <header>
        {#if focus}
          <a class="btn icon-only back" href={backHref} aria-label={i18n.t.nav.back} title={i18n.t.nav.back}>
            <ArrowLeft size={18} />
          </a>
        {:else}
          <MobileNav
            title={i18n.t.app.documentTitle(site.name)}
            path={page.url.pathname}
            items={visibleNav.map((item) => ({ href: item.href, label: item.label(), icon: item.icon, active: isActive(item.href) }))}
          />
        {/if}
        <nav class="breadcrumb" aria-label={i18n.t.nav.breadcrumb}>
          <ol>
            {#each breadcrumbs as crumb, index (crumb.href)}
              <li>
                {#if index > 0}<ChevronRight size={14} aria-hidden="true" />{/if}
                {#if index === breadcrumbs.length - 1}
                  <span aria-current="page">
                    {#if index === 0}<House size={15} aria-hidden="true" />{/if}
                    {crumb.label}
                  </span>
                {:else}
                  <a href={crumb.href}>
                    {#if index === 0}<House size={15} aria-hidden="true" />{/if}
                    {crumb.label}
                  </a>
                {/if}
              </li>
            {/each}
          </ol>
        </nav>
        <div class="user-menu" bind:this={userMenu}>
          <button
            type="button"
            class="user-button"
            aria-haspopup="menu"
            aria-expanded={userMenuOpen}
            aria-label={i18n.t.nav.userMenu}
            onclick={() => (userMenuOpen = !userMenuOpen)}
          >
            <span class="avatar" aria-hidden="true">
              {#if session.user.image && !avatarFailed}
                <img src={session.user.image} alt="" referrerpolicy="no-referrer" onerror={() => (avatarFailed = true)} />
              {:else}
                {initials}
              {/if}
            </span>
            <span class="user-name">{session.user.name}</span>
            <ChevronDown size={16} />
          </button>
          {#if userMenuOpen}
            <div class="dropdown" role="menu">
              <div class="who">
                <strong>{session.user.name}</strong>
                <span class="muted">{session.user.email}</span>
                <span class="muted">{i18n.t.roles[session.user.role]}</span>
              </div>
              <a href="/preferences" role="menuitem" onclick={() => (userMenuOpen = false)}><SlidersHorizontal size={16} /> {i18n.t.nav.preferences}</a>
              <button type="button" role="menuitem" onclick={signOut}><LogOut size={16} /> {i18n.t.nav.signOut}</button>
            </div>
          {/if}
        </div>
      </header>
      <main>{@render children()}</main>
    </div>
  </div>
{/if}

<Toaster />

<style>
  .shell {
    display: grid;
    grid-template-columns: 230px 1fr;
    min-height: 100vh;
    transition: grid-template-columns 0.15s ease;
  }
  .shell.collapsed {
    grid-template-columns: 60px 1fr;
  }
  .shell.focus {
    grid-template-columns: 1fr;
  }
  aside[hidden] {
    display: none;
  }
  .back {
    border-color: transparent;
    margin-left: -0.5rem;
    flex-shrink: 0;
  }
  /* Barra lateral: un plano algo más hundido que el contenido, con un brillo
     del color principal arriba, donde va la marca. */
  aside {
    background:
      radial-gradient(120% 40% at 0% 0%, color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%),
      var(--surface-2);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    padding: 0.5rem 0.7rem 1rem;
    gap: 0.75rem;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow: hidden;
  }
  .label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .collapsed .label {
    display: none;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-family: var(--font-display);
    font-size: 1.08rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--text);
    text-decoration: none;
    padding: 0 0.35rem 0.75rem;
    height: 56px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--border);
  }
  .brand img {
    max-height: 28px;
    max-width: 64px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .collapsed .brand img {
    max-width: 28px;
  }
  .menu {
    display: grid;
    gap: 0.2rem;
  }
  .menu a,
  .toggle {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    color: var(--muted);
    font-weight: 500;
    text-decoration: none;
    transition:
      background-color 0.12s ease,
      color 0.12s ease;
  }
  .menu a :global(svg),
  .toggle :global(svg) {
    flex-shrink: 0;
  }
  .menu a:hover,
  .toggle:hover {
    background: var(--hover);
    color: var(--text);
  }
  /* Elemento activo: una pestaña en relieve con un filete del color principal. */
  .menu a.active {
    background: var(--surface);
    border-color: var(--border);
    box-shadow: var(--shadow-sm);
    color: var(--text);
    font-weight: 600;
  }
  .menu a.active :global(svg) {
    color: var(--primary-text);
  }
  .menu a.active::before {
    content: '';
    position: absolute;
    left: -0.7rem;
    top: 0.45rem;
    bottom: 0.45rem;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--primary);
  }
  .toggle {
    margin-top: auto;
    border: 0;
    background: none;
    cursor: pointer;
    color: var(--muted);
    width: 100%;
    text-align: left;
  }
  .main {
    min-width: 0;
  }
  header {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: center;
    height: var(--header-height);
    padding: 0 2rem;
    border-bottom: 1px solid var(--border);
    background: color-mix(in oklab, var(--bg) 82%, transparent);
    backdrop-filter: blur(10px) saturate(1.4);
    position: sticky;
    top: 0;
    z-index: 10;
  }
  .breadcrumb {
    min-width: 0;
    margin-right: auto;
  }
  .breadcrumb ol {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.35rem;
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 0.9rem;
  }
  .breadcrumb li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--muted);
  }
  .breadcrumb a,
  .breadcrumb span {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .breadcrumb a {
    color: var(--muted);
    text-decoration: none;
  }
  .breadcrumb a:hover {
    color: var(--text);
    text-decoration: underline;
  }
  .breadcrumb [aria-current='page'] {
    color: var(--text);
    font-weight: 500;
  }
  .user-menu {
    position: relative;
    flex-shrink: 0;
  }
  .user-button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.15rem 0.5rem 0.15rem 0.15rem;
    border: 1px solid transparent;
    border-radius: 999px;
    background: none;
    cursor: pointer;
  }
  .user-button:hover,
  .user-button[aria-expanded='true'] {
    background: var(--hover);
    border-color: var(--border);
  }
  .avatar {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    overflow: hidden;
    background: var(--primary);
    color: var(--on-primary);
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--border);
    font-size: 0.72rem;
    font-weight: 600;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .user-name {
    font-weight: 500;
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dropdown {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    min-width: 230px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 0.35rem;
    display: grid;
  }
  .who {
    display: grid;
    padding: 0.5rem 0.6rem 0.6rem;
    margin-bottom: 0.35rem;
    border-bottom: 1px solid var(--border);
    font-size: 0.9rem;
  }
  .who span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dropdown a,
  .dropdown button {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.45rem 0.6rem;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text);
    text-decoration: none;
    cursor: pointer;
    text-align: left;
    width: 100%;
  }
  .dropdown a:hover,
  .dropdown button:hover {
    background: var(--hover);
  }
  main {
    padding: 2rem;
    max-width: 1200px;
  }
  .focus main {
    max-width: none;
  }
  .loading {
    padding: 2rem;
  }
  /* Fondo del acceso: dos halos del color principal sobre una trama de puntos. */
  .public {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 1rem;
    background:
      radial-gradient(60% 50% at 15% 10%, color-mix(in oklab, var(--primary) 18%, transparent), transparent 70%),
      radial-gradient(50% 45% at 90% 95%, color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%),
      radial-gradient(circle at 1px 1px, var(--border-strong) 1px, transparent 0) 0 0 / 22px 22px,
      var(--bg);
  }
  .public-language {
    position: fixed;
    top: 1rem;
    right: 1rem;
  }
  .language {
    width: auto;
  }
  /* En pantallas estrechas la barra lateral se oculta: el menú se abre con el
     botón de la cabecera (MobileNav). El mismo corte está en MobileNav.svelte. */
  @media (max-width: 760px) {
    .shell,
    .shell.collapsed {
      grid-template-columns: 1fr;
    }
    aside {
      display: none;
    }
    header {
      gap: 0.5rem;
      padding: 0 1rem;
    }
    /* Solo las dos últimas migas, en una línea: la cabecera mide 56 px. */
    .breadcrumb ol {
      flex-wrap: nowrap;
    }
    .breadcrumb li:not(:nth-last-child(-n + 2)),
    .breadcrumb li:nth-last-child(2) > :global(svg) {
      display: none;
    }
    .breadcrumb li {
      min-width: 0;
    }
    .breadcrumb li:last-child span {
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .breadcrumb li:last-child span :global(svg) {
      vertical-align: -2px;
      margin-right: 0.35rem;
    }
    .user-button {
      padding: 0.15rem;
    }
    .user-name {
      display: none;
    }
    .dropdown {
      max-width: calc(100vw - 2rem);
    }
    main {
      padding: 1rem;
    }
  }
</style>
