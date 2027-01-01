<script lang="ts">
  import { page } from '$app/state';
  import { mediaUrl } from '#lib/api.ts';
  import { brandMarkUrl } from '@repo/shared/brand-mark';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';

  // Better Auth vuelve aquí con ?error=... si la cuenta no está autorizada o está inactiva.
  const denied = $derived(page.url.searchParams.has('error'));
  let failed = $state(false);
  let busy = $state(false);

  async function signIn() {
    busy = true;
    failed = false;
    try {
      await session.signIn();
    } catch {
      failed = true;
      busy = false;
    }
  }
</script>

<div class="card login">
  {#if site.settings?.logo}
    <img src={mediaUrl(site.settings.logo)} alt="" />
  {:else if site.settings?.colorPrimary}
    <img class="mark" src={brandMarkUrl(site.settings.colorPrimary)} alt="" />
  {/if}
  <h1>{site.name || i18n.t.app.title}</h1>
  <p class="muted">{i18n.t.login.title}</p>

  {#if denied}<div class="alert error" role="alert">{i18n.t.login.noAccess}</div>{/if}
  {#if failed}<div class="alert error" role="alert">{i18n.t.login.failed}</div>{/if}

  <button type="button" class="btn primary" disabled={busy} onclick={signIn}>{i18n.t.login.signInWithGoogle}</button>
</div>

<style>
  /* Tarjeta de acceso con un filete del color principal arriba. */
  .login {
    width: min(400px, 100%);
    text-align: center;
    display: grid;
    gap: 0.5rem;
    justify-items: center;
    padding: 2.5rem 2.25rem 2.25rem;
    border-top: 4px solid var(--primary);
    box-shadow: var(--shadow);
  }
  .login h1 {
    margin: 0.5rem 0 0;
    font-size: 2rem;
  }
  .mark {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    box-shadow: 0 6px 18px -6px color-mix(in oklab, var(--primary) 60%, transparent);
  }
  img {
    max-height: 64px;
    max-width: 160px;
    object-fit: contain;
  }
  .btn {
    margin-top: 1rem;
    justify-content: center;
    width: 100%;
    padding-block: 0.65rem;
  }
</style>
