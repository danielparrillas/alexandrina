<script lang="ts">
  import FileText from '@lucide/svelte/icons/file-text';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Video from '@lucide/svelte/icons/video';
  import type { Locale } from '@repo/shared/locales';
  import { renderMarkdown } from '@repo/shared/markdown';
  import type { PostStatus } from '@repo/shared/schemas';
  import type { InferResponseType } from 'hono/client';
  import { beforeNavigate, goto } from '$app/navigation';
  import { api, MEDIA_URL, unwrap } from '#lib/api.ts';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { formatBytes, i18n, localeName } from '#lib/i18n.svelte.ts';
  import { documentLabel, slugify, youtubeId } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { localized, site } from '#lib/site.svelte.ts';
  import type { MediaItem } from '#lib/upload.ts';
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
  let preview = $state(false);
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let invalid = $state<Set<string>>(new Set());

  let textarea: HTMLTextAreaElement | undefined = $state();
  let pickImage = $state(false);
  let pickDocument = $state(false);
  let videoOpen = $state(false);
  let videoUrl = $state('');
  let videoTitle = $state('');
  let videoError = $state('');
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
  }

  function sectionLabel(section: SectionList['items'][number]): string {
    const names = Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name]));
    return localized(names, defaultLocale);
  }

  function insert(text: string) {
    const el = textarea;
    const content = draft.content;
    const start = el?.selectionStart ?? content.length;
    const end = el?.selectionEnd ?? content.length;
    const before = content.slice(0, start);
    // Cada imagen, documento o video queda en su propio párrafo.
    const spacer = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const after = content.slice(end).replace(/^\n*/, '');
    update({ content: `${before}${spacer}${text}\n\n${after}` });
    preview = false;
    requestAnimationFrame(() => el?.focus());
  }

  function insertImage(item: MediaItem) {
    const alt = item.originalName.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '');
    insert(`![${alt}](media:${item.key})`);
  }

  function insertDocument(item: MediaItem) {
    const name = item.originalName.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '');
    insert(`[${name} (${documentLabel(item.originalName, formatBytes(item.size))})](media:${item.key})`);
  }

  function insertVideo() {
    const id = youtubeId(videoUrl);
    if (!id) {
      videoError = i18n.t.posts.videoInvalid;
      return;
    }
    insert(`![${videoTitle.trim().replace(/[[\]]/g, '') || i18n.t.posts.videoFallback}](youtube:${id})`);
    videoOpen = false;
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

  async function save() {
    busy = true;
    error = '';
    notice = '';
    invalid = new Set();
    try {
      if (!postId) {
        const translations = Object.fromEntries(
          Object.entries(drafts)
            .filter(([, d]) => d && d.title.trim())
            .map(([locale, d]) => [locale, translationBody(d as Draft)]),
        );
        const created = await unwrap(api.admin.posts.$post({ json: { sectionId, author, coverImage, translations } }));
        saved = snapshot();
        await site.refreshStatus();
        await goto(`/posts/${created.id}`, { replace: true });
        return;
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
          active = locale;
          throw e;
        }
        if (old?.exists && old.status === 'PUBLISHED' && d.status === 'DRAFT') unpublished = true;
      }
      if (latest) apply(latest);
      notice = unpublished ? i18n.t.posts.unpublished : i18n.t.app.saved;
      await site.refreshStatus();
    } catch (e) {
      error = errorText(e);
      const fields = invalidFields(e);
      invalid = new Set([...fields].map((path) => path.replace(/^translations\.[a-z]+\./, '')));
    } finally {
      busy = false;
    }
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
      if (result.wasPublished) notice = i18n.t.publish.stillVisible;
    } catch (e) {
      error = errorText(e);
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
  const previewHtml = $derived(
    preview ? renderMarkdown(draft.content, { mediaUrl: MEDIA_URL, videoFallbackTitle: i18n.t.posts.videoFallback }) : '',
  );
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
{#if notice}<div class="alert {notice === i18n.t.app.saved ? 'success' : 'info'}" role="status">{notice}</div>{/if}

{#if !loaded}
  <p class="muted">{i18n.t.app.loading}</p>
{:else if sections.length === 0}
  <div class="alert warning">{i18n.t.posts.needsSection}</div>
{:else}
  <section class="card grid-2">
    <div class="field">
      <label for="section">{i18n.t.posts.section}</label>
      <select id="section" bind:value={sectionId} disabled={sectionLocked}>
        {#each sections as section (section.id)}<option value={section.id}>{sectionLabel(section)}</option>{/each}
      </select>
      {#if sectionLocked}<p class="hint">{i18n.t.posts.sectionLocked}</p>{/if}
    </div>
    <div class="field">
      <label for="author">{i18n.t.posts.author}</label>
      <input id="author" bind:value={author} maxlength="100" aria-invalid={invalid.has('author')} />
      <p class="hint">{i18n.t.posts.authorHint}</p>
    </div>
    <ImageField label={i18n.t.posts.cover} bind:value={coverImage} />
  </section>

  <section class="card">
    <LocaleTabs {locales} bind:active>
      {#snippet badge(locale)}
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
        aria-invalid={invalid.has('title')}
        oninput={(event) => update({ title: event.currentTarget.value })}
      />
    </div>
    <div class="field">
      <label for="slug">{i18n.t.posts.fields.slug}</label>
      <input
        id="slug"
        value={draft.slug}
        maxlength="80"
        disabled={draft.slugLocked}
        aria-invalid={invalid.has('slug')}
        oninput={(event) => update({ slug: event.currentTarget.value, slugTouched: true })}
      />
      {#if draft.slugLocked}<p class="hint">{i18n.t.posts.slugLocked}</p>{/if}
    </div>
    <div class="field">
      <label for="excerpt">{i18n.t.posts.fields.excerpt}</label>
      <textarea
        id="excerpt"
        rows="2"
        maxlength="500"
        value={draft.excerpt}
        oninput={(event) => update({ excerpt: event.currentTarget.value })}
      ></textarea>
    </div>
    {#if coverImage}
      <div class="field">
        <label for="coverAlt">{i18n.t.posts.coverAlt}</label>
        <input
          id="coverAlt"
          maxlength="300"
          value={draft.coverAlt}
          oninput={(event) => update({ coverAlt: event.currentTarget.value })}
        />
      </div>
    {/if}

    <div class="field">
      <div class="row editor-head">
        <label for="content" class="grow">{i18n.t.posts.fields.content}</label>
        <button type="button" class="btn small" onclick={() => (pickImage = true)}><ImageIcon size={14} /> {i18n.t.posts.insertImage}</button>
        <button type="button" class="btn small" onclick={() => (pickDocument = true)}><FileText size={14} /> {i18n.t.posts.insertDocument}</button>
        <button
          type="button"
          class="btn small"
          onclick={() => {
            videoUrl = '';
            videoTitle = '';
            videoError = '';
            videoOpen = true;
          }}><Video size={14} /> {i18n.t.posts.insertVideo}</button
        >
        <button type="button" class="btn small" onclick={() => (preview = !preview)}>
          {preview ? i18n.t.posts.write : i18n.t.posts.preview}
        </button>
      </div>
      {#if preview}
        <!-- renderMarkdown usa html:false y solo admite media: y youtube: como recursos. -->
        <div class="preview">{@html previewHtml}</div>
      {:else}
        <textarea
          id="content"
          rows="18"
          bind:this={textarea}
          value={draft.content}
          aria-invalid={invalid.has('content')}
          oninput={(event) => update({ content: event.currentTarget.value })}
        ></textarea>
      {/if}
    </div>

    {#if postId && session.isAdmin && draft.exists}
      <button type="button" class="btn danger small" onclick={() => ((deleteTarget = 'translation'), (deleteOpen = true))}>
        {i18n.t.posts.deleteTranslation}
      </button>
    {/if}
  </section>
{/if}

<MediaPicker bind:open={pickImage} kind="IMAGE" onpick={insertImage} />
<MediaPicker bind:open={pickDocument} kind="DOCUMENT" onpick={insertDocument} />

<Dialog bind:open={videoOpen} title={i18n.t.posts.insertVideo}>
  <div class="field">
    <label for="video-url">{i18n.t.posts.videoPrompt}</label>
    <input id="video-url" bind:value={videoUrl} placeholder="https://www.youtube.com/watch?v=…" />
  </div>
  <div class="field">
    <label for="video-title">{i18n.t.posts.videoTitle}</label>
    <input id="video-title" bind:value={videoTitle} />
  </div>
  {#if videoError}<div class="alert error">{videoError}</div>{/if}
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (videoOpen = false)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={insertVideo}>{i18n.t.app.confirm}</button>
  {/snippet}
</Dialog>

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
  .editor-head {
    gap: 0.35rem;
    margin-bottom: 0.35rem;
  }
  .editor-head label {
    margin: 0;
  }
  textarea#content {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.9rem;
  }
  .preview {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 1rem;
    min-height: 300px;
    background: var(--surface);
  }
  .preview :global(img),
  .preview :global(iframe) {
    max-width: 100%;
  }
  .preview :global(iframe) {
    aspect-ratio: 16 / 9;
    width: 100%;
    border: 0;
  }
</style>
