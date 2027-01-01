<script lang="ts">
  import { LOCALE_CODES, type Locale } from '@repo/shared/locales';
  import { beforeNavigate, goto } from '$app/navigation';
  import { api, MEDIA_URL, unwrap } from '#lib/api.ts';
  import { aboutChanged, cleanAbout, type AboutTexts } from '#lib/about.ts';
  import ContentEditor from '#lib/components/ContentEditor.svelte';
  import ContentPreview from '#lib/components/ContentPreview.svelte';
  import ContentScreen from '#lib/components/ContentScreen.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import LocaleTabs from '#lib/components/LocaleTabs.svelte';
  import MediaPicker from '#lib/components/MediaPicker.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';

  let texts = $state<AboutTexts | null>(null);
  let saved = $state<AboutTexts>({});
  let locales = $state<Locale[]>([]);
  let defaultLocale = $state<Locale>('es');
  let active = $state<Locale>('es');
  let error = $state('');
  let invalid = $state<Set<string>>(new Set());
  let busy = $state(false);

  let contentEditor: ContentEditor | undefined = $state();
  // El texto se escribe en un editor a pantalla completa, con su propio «Guardar».
  let contentOpen = $state(false);
  // El texto al abrir la pantalla completa (o al guardar en ella): «Salir sin
  // guardar» vuelve a él.
  let contentBase = $state('');
  let pickImage = $state(false);
  let pickDocument = $state(false);
  let leaveOpen = $state(false);
  let leaveTo = $state<URL | null>(null);
  let leaving = false;

  async function load() {
    try {
      const { settings } = await unwrap(api.admin.settings.$get());
      defaultLocale = settings.defaultLocale;
      locales = LOCALE_CODES.filter((code) => settings.enabledLocales.includes(code));
      saved = { ...settings.about };
      texts = { ...settings.about };
      active = defaultLocale;
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    if (session.isAdmin) load();
  });

  /** Guarda el texto de todos los idiomas; devuelve si se guardó. */
  async function save(): Promise<boolean> {
    if (!texts) return false;
    busy = true;
    invalid = new Set();
    try {
      const result = await unwrap(api.admin.settings.about.$put({ json: { about: cleanAbout(texts) } }));
      saved = { ...result.about };
      texts = { ...result.about };
      await site.refreshStatus();
      toast.success(i18n.t.app.saved);
      return true;
    } catch (e) {
      toast.error(errorText(e));
      invalid = invalidFields(e);
      return false;
    } finally {
      busy = false;
    }
  }

  function openContent() {
    contentBase = texts?.[active] ?? '';
    contentOpen = true;
  }

  async function saveContent(): Promise<boolean> {
    const ok = await save();
    if (ok) contentBase = texts?.[active] ?? '';
    return ok;
  }

  const dirty = $derived(texts !== null && aboutChanged(texts, saved));

  beforeNavigate((navigation) => {
    if (!dirty || leaving || !navigation.to || navigation.type === 'leave') return;
    navigation.cancel();
    leaveTo = navigation.to.url;
    leaveOpen = true;
  });
</script>

<svelte:window
  onbeforeunload={(event) => {
    if (dirty) event.preventDefault();
  }}
/>

<h1>{i18n.t.about.title}</h1>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else if !texts}
  {#if error}<div class="alert error">{error}</div>{:else}<p class="muted">{i18n.t.app.loading}</p>{/if}
{:else}
  <p class="hint">{i18n.t.about.intro}</p>
  <form
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <section class="card">
      <LocaleTabs {locales} bind:active>
        {#snippet badge(locale)}
          {#if texts?.[defaultLocale]?.trim() && !texts[locale]?.trim()}
            <span class="badge warning">{i18n.t.settings.missingTranslation}</span>
          {/if}
        {/snippet}
      </LocaleTabs>
      <p class="hint">
        {active === defaultLocale ? i18n.t.about.defaultLocaleHint : i18n.t.about.otherLocaleHint(localeName(active))}
      </p>
      <ContentPreview
        value={texts[active] ?? ''}
        mediaUrl={MEDIA_URL}
        invalid={invalid.has(`about.${active}`)}
        onedit={openContent}
      />
    </section>

    <div class="save">
      <button type="submit" class="btn primary" disabled={busy || !dirty}>{busy ? i18n.t.app.saving : i18n.t.app.save}</button>
    </div>
  </form>
{/if}

<ContentScreen
  bind:open={contentOpen}
  title={i18n.t.about.title}
  subtitle={localeName(active)}
  {busy}
  canSave={dirty}
  changed={(texts?.[active] ?? '') !== contentBase}
  onsave={saveContent}
  ondiscard={() => texts && (texts[active] = contentBase)}
  onopened={() => contentEditor?.focus()}
>
  {#snippet children(bar)}
  {#if texts}
    <!-- Un editor por idioma: el historial de deshacer no pasa de una pestaña a otra. -->
    {#key active}
      <ContentEditor
        bind:this={contentEditor}
        id="about-{active}"
        page
        leading={bar.leading}
        trailing={bar.trailing}
        value={texts[active] ?? ''}
        mediaUrl={MEDIA_URL}
        onpickmedia={(kind) => (kind === 'IMAGE' ? (pickImage = true) : (pickDocument = true))}
        invalid={invalid.has(`about.${active}`)}
        onchange={(content) => texts && (texts[active] = content)}
      />
    {/key}
  {/if}
  {/snippet}
</ContentScreen>

<MediaPicker bind:open={pickImage} kind="IMAGE" onpick={(item) => contentEditor?.insertImage(item)} />
<MediaPicker bind:open={pickDocument} kind="DOCUMENT" onpick={(item) => contentEditor?.insertDocument(item)} />

<Dialog bind:open={leaveOpen} title={i18n.t.app.confirm}>
  <p>{i18n.t.app.unsavedChanges}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (leaveOpen = false)}>{i18n.t.app.cancel}</button>
    <button
      type="button"
      class="btn primary"
      onclick={() => {
        const target = leaveTo;
        leaveOpen = false;
        leaving = true;
        if (target) goto(target);
      }}>{i18n.t.app.confirm}</button
    >
  {/snippet}
</Dialog>

<style>
  .save {
    position: sticky;
    bottom: 0;
    padding: 0.75rem 0;
    background: var(--bg);
  }
</style>
