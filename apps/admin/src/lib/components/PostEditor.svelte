<script lang="ts">
  import type { Locale } from '@repo/shared/locales';
  import type { PostStatus } from '@repo/shared/schemas';
  import type { InferResponseType } from 'hono/client';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import { tick } from 'svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { api, MEDIA_URL, unwrap } from '#lib/api.ts';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { apiIssues, draftIssues, type FieldIssue, slugify } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';
  import { localized, site } from '#lib/site.svelte.ts';
  import ContentEditor from './ContentEditor.svelte';
  import ContentPreview from './ContentPreview.svelte';
  import ContentScreen from './ContentScreen.svelte';
  import Dialog from './Dialog.svelte';
  import ImageField from './ImageField.svelte';
  import LocaleTabs from './LocaleTabs.svelte';
  import MediaPicker from './MediaPicker.svelte';

  type Post = InferResponseType<(typeof api.admin.posts)[':id']['$get'], 200>;
  type SectionList = InferResponseType<typeof api.admin.sections.$get, 200>;

  type Draft = {
    exists: boolean;
    slug: string;
    title: string;
    excerpt: string;
    content: string;
    coverAlt: string;
    status: PostStatus;
    slugLocked: boolean;
    slugTouched: boolean;
  };

  let { postId }: { postId: string | null } = $props();

  const settings = $derived(site.settings);
  const locales = $derived<Locale[]>(settings?.enabledLocales ?? []);
  const defaultLocale = $derived<Locale>(settings?.defaultLocale ?? 'es');

  let loaded = $state(false);
  let sections = $state<SectionList['items']>([]);
  let sectionId = $state('');
  let author = $state('');
  let coverImage = $state<string | null>(null);
  let sectionLocked = $state(false);
  let drafts = $state<Partial<Record<Locale, Draft>>>({});
  let saved = $state('');
  let active = $state<Locale>('es');
  let busy = $state(false);
  // Solo el error al cargar queda fijo en la página; lo demás son avisos (toast).
  let error = $state('');
  let issues = $state<FieldIssue[]>([]);

  let contentEditor: ContentEditor | undefined = $state();
  // El contenido se escribe en un editor a pantalla completa, con su propio «Guardar».
  let contentOpen = $state(false);
  // El contenido al abrir la pantalla completa (o al guardar en ella): «Salir sin
  // guardar» vuelve a él.
  let contentBase = $state('');
  let pickImage = $state(false);
  let pickDocument = $state(false);
  let copySource = $state<Locale | null>(null);
  let deleteTarget = $state<'post' | 'translation' | null>(null);
  let leaveTo = $state<URL | null>(null);
  // Cada diálogo tiene su propio `open`; el dato se conserva al cerrar para que el
  // texto no desaparezca durante la animación.
  let copyOpen = $state(false);
  let deleteOpen = $state(false);
  let leaveOpen = $state(false);
  let leaving = false;

  function emptyDraft(): Draft {
    return {
      exists: false,
      slug: '',
      title: '',
      excerpt: '',
      content: '',
      coverAlt: '',
      status: 'DRAFT',
      slugLocked: false,
      slugTouched: false,
    };
  }

  function snapshot(): string {
    return JSON.stringify({ sectionId, author, coverImage, drafts });
  }

  const dirty = $derived(loaded && snapshot() !== saved);
  const draft = $derived(drafts[active] ?? emptyDraft());

  function apply(post: Post) {
    sectionId = post.sectionId;
    author = post.author ?? '';
    coverImage = post.coverImage;
    sectionLocked = post.sectionLocked;
    const next: Partial<Record<Locale, Draft>> = {};
    for (const locale of locales) {
      const t = post.translations[locale];
      next[locale] = t
        ? {
            exists: true,
            slug: t.slug,
            title: t.title,
            excerpt: t.excerpt,
            content: t.content,
            coverAlt: t.coverAlt ?? '',
            status: t.status,
            slugLocked: t.slugLocked,
            slugTouched: true,
          }
        : emptyDraft();
    }
    drafts = next;
    saved = snapshot();
  }

  $effect(() => {
    if (!settings || loaded) return;
    active = locales.includes(i18n.locale) ? i18n.locale : defaultLocale;
    (async () => {
      try {
        sections = (await unwrap(api.admin.sections.$get())).items;
        if (postId) apply(await unwrap(api.admin.posts[':id'].$get({ param: { id: postId } })));
        else {
          sectionId = sections[0]?.id ?? '';
          drafts = Object.fromEntries(locales.map((l) => [l, emptyDraft()]));
          saved = snapshot();
        }
      } catch (e) {
        error = errorText(e);
      }
      loaded = true;
    })();
  });

  function update(patch: Partial<Draft>) {
    const current = drafts[active] ?? emptyDraft();
    const next = { ...current, ...patch };
    // La dirección sigue al título hasta que se edita a mano o queda bloqueada.
    if (patch.title !== undefined && !current.slugTouched && !current.slugLocked) next.slug = slugify(patch.title);
    drafts[active] = next;
    // Al corregir un campo se quita su marca (el slug cambia con el título).
    const touched = Object.keys(patch);
    if (next.slug !== current.slug) touched.push('slug');
    clearIssues(active, touched);
  }

  function clearIssues(locale: Locale | null, fields: string[]) {
    if (issues.some((i) => i.locale === locale && fields.includes(i.field))) {
      issues = issues.filter((i) => !(i.locale === locale && fields.includes(i.field)));
    }
  }

  function issueFor(field: string, locale: Locale | null = active): FieldIssue | undefined {
    return issues.find((i) => i.field === field && i.locale === locale);
  }

  function issueMessage(field: string, locale: Locale | null): string {
    const issue = issueFor(field, locale);
    return issue ? issueText(issue) : '';
  }

  function issueText(issue: FieldIssue): string {
    const t = i18n.t.posts.fieldErrors;
    if (issue.reason === 'slug') return t.slug;
    if (issue.reason === 'invalid') return t.invalid;
    if (issue.field === 'slug') return t.slugRequired;
    const anyTitle = Object.values(drafts).some((d) => d?.title.trim());
    return !postId && !anyTitle ? t.titleRequiredNew : t.titleRequired;
  }

  /** Lleva a la pestaña del primer error (si la actual no tiene) y enfoca el campo. */
  async function reveal(found: FieldIssue[]) {
    const first = found.find((i) => i.locale === active) ?? found.find((i) => i.locale === null) ?? found[0];
    if (first?.locale && first.locale !== active) active = first.locale;
    // Un error en el contenido se ve en el editor a pantalla completa; otro, en la página.
    if (first) contentOpen = first.field === 'content';
    await tick();
    document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus();
  }

  function sectionLabel(section: SectionList['items'][number]): string {
    const names = Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name]));
    return localized(names, defaultLocale);
  }

  function copyFrom() {
    const source = copySource ? drafts[copySource] : undefined;
    if (source) update({ title: source.title, excerpt: source.excerpt, content: source.content, coverAlt: source.coverAlt });
    copyOpen = false;
  }

  function translationBody(d: Draft) {
    return {
      slug: d.slug,
      title: d.title,
      excerpt: d.excerpt,
      content: d.content,
      coverAlt: d.coverAlt.trim() ? d.coverAlt : null,
      status: d.status,
    };
  }

  /** Guarda el post; devuelve si se guardó. */
  async function save(): Promise<boolean> {
    busy = true;
    issues = [];
    const found = draftIssues(drafts, [active, ...locales.filter((l) => l !== active)], !postId);
    if (found.length > 0) {
      issues = found;
      toast.error(i18n.t.errors.VALIDATION);
      busy = false;
      await reveal(found);
      return false;
    }
    let failing: Locale | null = null;
    try {
      if (!postId) {
        const translations = Object.fromEntries(
          Object.entries(drafts)
            .filter(([, d]) => d && d.title.trim())
            .map(([locale, d]) => [locale, translationBody(d as Draft)]),
        );
        const created = await unwrap(api.admin.posts.$post({ json: { sectionId, author, coverImage, translations } }));
        saved = snapshot();
        toast.success(i18n.t.posts.created);
        await site.refreshStatus();
        await goto(`/posts/${created.id}`, { replace: true });
        return true;
      }
      const before = JSON.parse(saved) as { sectionId: string; author: string; coverImage: string | null; drafts: typeof drafts };
      let unpublished = false;
      let latest: Post | null = null;
      if (before.sectionId !== sectionId || before.author !== author || before.coverImage !== coverImage) {
        latest = await unwrap(api.admin.posts[':id'].$put({ param: { id: postId }, json: { sectionId, author, coverImage } }));
      }
      for (const locale of locales) {
        const d = drafts[locale];
        const old = before.drafts[locale];
        if (!d || !d.title.trim() || JSON.stringify(d) === JSON.stringify(old)) continue;
        try {
          latest = await unwrap(
            api.admin.posts[':id'].translations[':locale'].$put({
              param: { id: postId, locale },
              json: translationBody(d),
            }),
          );
        } catch (e) {
          failing = locale;
          throw e;
        }
        if (old?.exists && old.status === 'PUBLISHED' && d.status === 'DRAFT') unpublished = true;
      }
      if (latest) apply(latest);
      if (unpublished) toast.info(i18n.t.posts.unpublished);
      else toast.success(i18n.t.app.saved);
      await site.refreshStatus();
      return true;
    } catch (e) {
      toast.error(errorText(e));
      issues = apiIssues(invalidFields(e), failing);
      if (failing && failing !== active) active = failing;
      await reveal(issues);
      return false;
    } finally {
      busy = false;
    }
  }

  function openContent() {
    contentBase = draft.content;
    contentOpen = true;
  }

  async function saveContent(): Promise<boolean> {
    const ok = await save();
    if (ok) contentBase = draft.content;
    return ok;
  }

  async function confirmDelete() {
    deleteOpen = false;
    if (!postId || !deleteTarget) return;
    try {
      if (deleteTarget === 'post') {
        await unwrap(api.admin.posts[':id'].$delete({ param: { id: postId } }));
        saved = snapshot();
        await site.refreshStatus();
        await goto('/posts');
        return;
      }
      const result = await unwrap(
        api.admin.posts[':id'].translations[':locale'].$delete({ param: { id: postId, locale: active } }),
      );
      await site.refreshStatus();
      if (result.deletedPost) {
        saved = snapshot();
        await goto('/posts');
        return;
      }
      apply(await unwrap(api.admin.posts[':id'].$get({ param: { id: postId } })));
      if (result.wasPublished) toast.info(i18n.t.publish.stillVisible);
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  beforeNavigate((navigation) => {
    if (!dirty || leaving || !navigation.to || navigation.type === 'leave') return;
    navigation.cancel();
    leaveTo = navigation.to.url;
    leaveOpen = true;
  });

  const existingCount = $derived(Object.values(drafts).filter((d) => d?.exists).length);
  const anyPublished = $derived(Object.values(drafts).some((d) => d?.exists && d.status === 'PUBLISHED'));
  const copySources = $derived(locales.filter((l) => l !== active && drafts[l]?.title.trim()));
</script>

<svelte:window
  onbeforeunload={(event) => {
    if (dirty) event.preventDefault();
  }}
/>

<div class="row head">
  <h1 class="grow">{postId ? i18n.t.posts.editTitle : i18n.t.posts.new}</h1>
  {#if postId && session.isAdmin}
    <button type="button" class="btn danger" onclick={() => ((deleteTarget = 'post'), (deleteOpen = true))}>{i18n.t.posts.deletePost}</button>
  {/if}
  <button type="button" class="btn primary" disabled={busy || !dirty || !sectionId} onclick={save}>
    {busy ? i18n.t.app.saving : i18n.t.app.save}
  </button>
</div>

{#if error}<div class="alert error" role="alert">{error}</div>{/if}

{#if !loaded}
  <p class="muted">{i18n.t.app.loading}</p>
{:else if sections.length === 0}
  <div class="alert warning">{i18n.t.posts.needsSection}</div>
{:else}
  <section class="card grid-2">
    <div class="field">
      <label for="section">{i18n.t.posts.section}</label>
      <select
        id="section"
        bind:value={sectionId}
        disabled={sectionLocked}
        aria-invalid={Boolean(issueFor('sectionId', null))}
        onchange={() => clearIssues(null, ['sectionId'])}
      >
        {#each sections as section (section.id)}<option value={section.id}>{sectionLabel(section)}</option>{/each}
      </select>
      {#if sectionLocked}<p class="hint">{i18n.t.posts.sectionLocked}</p>{/if}
      {@render fieldError('sectionId', null)}
    </div>
    <div class="field">
      <label for="author">{i18n.t.posts.author}</label>
      <input
        id="author"
        bind:value={author}
        maxlength="100"
        aria-invalid={Boolean(issueFor('author', null))}
        oninput={() => clearIssues(null, ['author'])}
      />
      {@render fieldError('author', null)}
      <p class="hint">{i18n.t.posts.authorHint}</p>
    </div>
    <div>
      <ImageField label={i18n.t.posts.cover} bind:value={coverImage} />
      {@render fieldError('coverImage', null)}
    </div>
  </section>

  <section class="card">
    <LocaleTabs {locales} bind:active>
      {#snippet badge(locale)}
        {#if issues.some((i) => i.locale === locale)}
          <span class="tab-error" title={i18n.t.posts.fieldErrors.tab} aria-label={i18n.t.posts.fieldErrors.tab}>
            <CircleAlert size={14} />
          </span>
        {/if}
        <span class="badge {drafts[locale]?.exists ? drafts[locale]?.status : ''}">
          {i18n.t.status[drafts[locale]?.exists ? (drafts[locale]?.status ?? 'none') : 'none']}
        </span>
      {/snippet}
    </LocaleTabs>

    {#if !draft.exists}<p class="hint notice">{i18n.t.posts.notCreated}</p>{/if}

    <div class="row tools">
      {#if copySources.length > 0}
        <select
          class="copy"
          value=""
          aria-label={i18n.t.posts.copyFrom}
          onchange={(event) => {
            const value = event.currentTarget.value;
            copySource = copySources.find((l) => l === value) ?? null;
            if (copySource) copyOpen = true;
            event.currentTarget.value = '';
          }}
        >
          <option value="">{i18n.t.posts.copyFrom}</option>
          {#each copySources as locale (locale)}<option value={locale}>{localeName(locale)}</option>{/each}
        </select>
      {/if}
      <label class="toggle">
        <input
          type="checkbox"
          checked={draft.status === 'PUBLISHED'}
          disabled={!draft.title.trim()}
          onchange={(event) => update({ status: event.currentTarget.checked ? 'PUBLISHED' : 'DRAFT' })}
        />
        {i18n.t.posts.publishToggle}
      </label>
    </div>
    {#if draft.status === 'PUBLISHED'}<p class="hint">{i18n.t.posts.publishHint}</p>{/if}

    <div class="field">
      <label for="title">{i18n.t.posts.fields.title}</label>
      <input
        id="title"
        value={draft.title}
        maxlength="200"
        aria-invalid={Boolean(issueFor('title'))}
        oninput={(event) => update({ title: event.currentTarget.value })}
      />
      {@render fieldError('title')}
    </div>
    <div class="field">
      <label for="slug">{i18n.t.posts.fields.slug}</label>
      <input
        id="slug"
        value={draft.slug}
        maxlength="80"
        disabled={draft.slugLocked}
        aria-invalid={Boolean(issueFor('slug'))}
        oninput={(event) => update({ slug: event.currentTarget.value, slugTouched: true })}
      />
      {@render fieldError('slug')}
      {#if draft.slugLocked}<p class="hint">{i18n.t.posts.slugLocked}</p>{/if}
    </div>
    <div class="field">
      <label for="excerpt">{i18n.t.posts.fields.excerpt}</label>
      <textarea
        id="excerpt"
        rows="2"
        maxlength="500"
        value={draft.excerpt}
        aria-invalid={Boolean(issueFor('excerpt'))}
        oninput={(event) => update({ excerpt: event.currentTarget.value })}
      ></textarea>
      {@render fieldError('excerpt')}
    </div>
    {#if coverImage}
      <div class="field">
        <label for="coverAlt">{i18n.t.posts.coverAlt}</label>
        <input
          id="coverAlt"
          maxlength="300"
          value={draft.coverAlt}
          aria-invalid={Boolean(issueFor('coverAlt'))}
          oninput={(event) => update({ coverAlt: event.currentTarget.value })}
        />
        {@render fieldError('coverAlt')}
      </div>
    {/if}

    <ContentPreview value={draft.content} mediaUrl={MEDIA_URL} invalid={Boolean(issueFor('content'))} onedit={openContent} />
    {@render fieldError('content')}

    {#if postId && session.isAdmin && draft.exists}
      <button type="button" class="btn danger small" onclick={() => ((deleteTarget = 'translation'), (deleteOpen = true))}>
        {i18n.t.posts.deleteTranslation}
      </button>
    {/if}
  </section>
{/if}

<ContentScreen
  bind:open={contentOpen}
  title={draft.title.trim() || (postId ? i18n.t.posts.editTitle : i18n.t.posts.new)}
  subtitle={localeName(active)}
  {busy}
  canSave={dirty && Boolean(sectionId)}
  changed={draft.content !== contentBase}
  onsave={saveContent}
  ondiscard={() => update({ content: contentBase })}
  onopened={() => contentEditor?.focus()}
>
  {#snippet children(bar)}
  <!-- Un editor por idioma: el historial de deshacer no pasa de una pestaña a otra. -->
  {#key active}
    <ContentEditor
      bind:this={contentEditor}
      id="content"
      page
      leading={bar.leading}
      trailing={bar.trailing}
      value={draft.content}
      mediaUrl={MEDIA_URL}
      onpickmedia={(kind) => (kind === 'IMAGE' ? (pickImage = true) : (pickDocument = true))}
      invalid={Boolean(issueFor('content'))}
      onchange={(content) => update({ content })}
    />
    <div class="page-error">{@render fieldError('content')}</div>
  {/key}
  {/snippet}
</ContentScreen>

<MediaPicker bind:open={pickImage} kind="IMAGE" onpick={(item) => contentEditor?.insertImage(item)} />
<MediaPicker bind:open={pickDocument} kind="DOCUMENT" onpick={(item) => contentEditor?.insertDocument(item)} />

<Dialog bind:open={copyOpen} title={i18n.t.posts.copyFrom}>
  <p>{copySource ? i18n.t.posts.copyConfirm(localeName(copySource)) : ''}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (copyOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={copyFrom}>{i18n.t.app.confirm}</button>
  {/snippet}
</Dialog>

<Dialog bind:open={deleteOpen} title={i18n.t.app.delete}>
  {#if deleteTarget === 'post'}
    <p>{i18n.t.posts.deletePostConfirm}</p>
    {#if anyPublished}<div class="alert warning">{i18n.t.publish.stillVisible}</div>{/if}
  {:else}
    <p>{i18n.t.posts.deleteTranslationConfirm(localeName(active))}</p>
    {#if existingCount === 1}<div class="alert warning">{i18n.t.posts.lastTranslation}</div>{/if}
    {#if draft.status === 'PUBLISHED'}<div class="alert warning">{i18n.t.publish.stillVisible}</div>{/if}
  {/if}
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (deleteOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={confirmDelete}>{i18n.t.app.delete}</button>
  {/snippet}
</Dialog>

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

{#snippet fieldError(field: string, locale: Locale | null = active)}
  {#if issueFor(field, locale)}<p class="hint error">{issueMessage(field, locale)}</p>{/if}
{/snippet}

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .tools {
    justify-content: space-between;
    margin-bottom: 0.5rem;
  }
  .copy {
    width: auto;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
  }
  .notice {
    margin-bottom: 0.75rem;
  }
  .hint.error {
    color: var(--danger);
  }
  .tab-error {
    display: inline-flex;
    color: var(--danger);
  }
  .page-error {
    max-width: 900px;
    margin-inline: auto;
  }
</style>
