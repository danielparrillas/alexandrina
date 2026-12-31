<script lang="ts">
  import '../app.css';
  import FileText from '@lucide/svelte/icons/file-text';
  import FolderTree from '@lucide/svelte/icons/folder-tree';
  import House from '@lucide/svelte/icons/house';
  import Images from '@lucide/svelte/icons/images';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Settings from '@lucide/svelte/icons/settings';
  import Users from '@lucide/svelte/icons/users';
  import { LOCALE_CODES } from '@repo/shared/locales';
  import type { Component, Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { mediaUrl, setUnauthorizedHandler } from '#lib/api.ts';
  import PublishBar from '#lib/components/PublishBar.svelte';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';

  let { children }: { children: Snippet } = $props();

  const PUBLIC_PATHS = ['/login'];
  const isPublic = $derived(PUBLIC_PATHS.includes(page.url.pathname));

  type NavItem = { href: string; label: () => string; icon: Component; adminOnly?: boolean };
  const nav: NavItem[] = [
    { href: '/dashboard', label: () => i18n.t.nav.dashboard, icon: House },
    { href: '/posts', label: () => i18n.t.nav.posts, icon: FileText },
    { href: '/media', label: () => i18n.t.nav.media, icon: Images },
    { href: '/sections', label: () => i18n.t.nav.sections, icon: FolderTree, adminOnly: true },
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

  async function signOut() {
    await session.signOut();
    site.clear();
    goto('/login');
  }

  function isActive(href: string) {
    return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
  }
</script>

<svelte:head>
  <title>{site.name ? `${site.name} · ${i18n.t.app.title}` : i18n.t.app.title}</title>
  {#if site.settings?.favicon}<link rel="icon" href={mediaUrl(site.settings.favicon)} />{/if}
</svelte:head>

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
  <div class="shell">
    <aside>
      <a class="brand" href="/dashboard">
        {#if site.settings?.logo}
          <img src={mediaUrl(site.settings.logo)} alt="" />
        {/if}
        <span>{site.name || i18n.t.app.title}</span>
      </a>
      <nav aria-label={i18n.t.nav.menu}>
        {#each nav.filter((item) => !item.adminOnly || session.isAdmin) as item (item.href)}
          <a href={item.href} class={{ active: isActive(item.href) }} aria-current={isActive(item.href) ? 'page' : undefined}>
            <item.icon size={18} />
            {item.label()}
          </a>
        {/each}
      </nav>
      <div class="me">
        {@render languagePicker()}
        <div class="user">
          <strong>{session.user.name}</strong>
          <span class="muted">{i18n.t.roles[session.user.role]}</span>
        </div>
        <button type="button" class="btn small" onclick={signOut}><LogOut size={14} /> {i18n.t.nav.signOut}</button>
      </div>
    </aside>
    <div class="main">
      <header><PublishBar /></header>
      <main>{@render children()}</main>
    </div>
  </div>
{/if}

<style>
  .shell {
    display: grid;
    grid-template-columns: 230px 1fr;
    min-height: 100vh;
  }
  aside {
    background: var(--surface);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    padding: 1rem 0.75rem;
    gap: 1.25rem;
    position: sticky;
    top: 0;
    height: 100vh;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 700;
    color: var(--text);
    text-decoration: none;
    padding: 0 0.5rem;
  }
  .brand img {
    max-height: 32px;
    max-width: 64px;
    object-fit: contain;
  }
  nav {
    display: grid;
    gap: 0.15rem;
  }
  nav a {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem;
    border-radius: 6px;
    color: var(--text);
    text-decoration: none;
  }
  nav a:hover {
    background: var(--bg);
  }
  nav a.active {
    background: var(--bg);
    color: var(--primary);
    font-weight: 600;
  }
  .me {
    margin-top: auto;
    display: grid;
    gap: 0.5rem;
    padding: 0 0.5rem;
  }
  .user {
    display: grid;
    font-size: 0.9rem;
  }
  .main {
    min-width: 0;
  }
  header {
    display: flex;
    justify-content: flex-end;
    padding: 0.75rem 1.5rem;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  main {
    padding: 1.5rem;
    max-width: 1100px;
  }
  .loading {
    padding: 2rem;
  }
  .public {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 1rem;
  }
  .public-language {
    position: fixed;
    top: 1rem;
    right: 1rem;
  }
  .language {
    width: auto;
  }
  @media (max-width: 760px) {
    .shell {
      grid-template-columns: 1fr;
    }
    aside {
      position: static;
      height: auto;
    }
  }
</style>
