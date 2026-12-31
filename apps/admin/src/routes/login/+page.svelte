<script lang="ts">
  import { page } from '$app/state';
  import { mediaUrl } from '#lib/api.ts';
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
  {/if}
  <h1>{site.name || i18n.t.app.title}</h1>
  <p class="muted">{i18n.t.login.title}</p>

  {#if denied}<div class="alert error" role="alert">{i18n.t.login.noAccess}</div>{/if}
  {#if failed}<div class="alert error" role="alert">{i18n.t.login.failed}</div>{/if}

  <button type="button" class="btn primary" disabled={busy} onclick={signIn}>{i18n.t.login.signInWithGoogle}</button>
</div>

<style>
  .login {
    width: min(380px, 100%);
    text-align: center;
    display: grid;
    gap: 0.5rem;
    justify-items: center;
    padding: 2rem;
  }
  .login h1 {
    margin: 0;
  }
  img {
    max-height: 64px;
    max-width: 160px;
    object-fit: contain;
  }
  .btn {
    margin-top: 0.75rem;
    justify-content: center;
    width: 100%;
  }
</style>
