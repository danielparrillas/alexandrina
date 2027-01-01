<script lang="ts">
  import type { Locale } from '@repo/shared/locales';
  import { SECTION_ICONS, type SectionIcon } from '@repo/shared/icons';
  import type { InferResponseType } from 'hono/client';
  import { goto } from '$app/navigation';
  import { api, unwrap } from '#lib/api.ts';
  import LocaleTabs from '#lib/components/LocaleTabs.svelte';
  import SectionIconView from '#lib/components/SectionIconView.svelte';
  import Sheet from '#lib/components/Sheet.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { slugify } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';
  import { toast } from '#lib/toast/toast.svelte.ts';

  type Section = InferResponseType<typeof api.admin.sections.$get, 200>['items'][number];
  type Translation = { slug: string; name: string; description: string };
  type Form = {
    id: string | null;
    key: string;
    icon: SectionIcon;
    sortOrder: number;
    translations: Partial<Record<Locale, Translation>>;
    lockedLocales: string[];
    touched: Partial<Record<Locale, boolean>>;
  };

  /** `null` crea una sección nueva. */
  let { sectionId }: { sectionId: string | null } = $props();

  let form = $state<Form | null>(null);
  let notFound = $state(false);
  let error = $state('');
  let active = $state<Locale>('es');
  let invalid = $state<Set<string>>(new Set());
  let busy = $state(false);
  let pickingIcon = $state(false);
  let iconQuery = $state('');

  const filteredIcons = $derived.by(() => {
    const query = iconQuery.trim().toLowerCase();
    return query ? SECTION_ICONS.filter((icon) => icon.includes(query)) : SECTION_ICONS;
  });

  function chooseIcon(icon: SectionIcon) {
    if (form) form.icon = icon;
    pickingIcon = false;
  }

  const locales = $derived<Locale[]>(site.settings?.enabledLocales ?? []);
  const defaultLocale = $derived<Locale>(site.settings?.defaultLocale ?? 'es');

  function isSectionIcon(value: string): value is SectionIcon {
    return (SECTION_ICONS as readonly string[]).includes(value);
  }

  function build(section: Section | null, count: number): Form {
    const translations: Partial<Record<Locale, Translation>> = {};
    for (const locale of locales) {
      const t = section?.translations[locale];
      translations[locale] = t ? { ...t } : { slug: '', name: '', description: '' };
    }
    return {
      id: section?.id ?? null,
      key: section?.key ?? '',
      icon: section && isSectionIcon(section.icon) ? section.icon : 'folder',
      sortOrder: section?.sortOrder ?? count,
      translations,
      lockedLocales: section?.lockedLocales ?? [],
      touched: Object.fromEntries(locales.map((l) => [l, Boolean(section?.translations[l])])),
    };
  }

  // La API no tiene una ruta por sección: la lista es corta y trae todo lo necesario.
  // Se espera a la configuración del sitio para conocer los idiomas activos.
  $effect(() => {
    if (!session.isAdmin || !site.settings || form) return;
    active = defaultLocale;
    unwrap(api.admin.sections.$get())
      .then(({ items }) => {
        const section = sectionId ? items.find((item) => item.id === sectionId) : null;
        if (sectionId && !section) notFound = true;
        else form = build(section ?? null, items.length);
      })
      .catch((e) => (error = errorText(e)));
  });

  function setTranslation(patch: Partial<Translation>) {
    if (!form) return;
    const current = form.translations[active] ?? { slug: '', name: '', description: '' };
    const next = { ...current, ...patch };
    if (patch.name !== undefined && !form.touched[active]) next.slug = slugify(patch.name);
    form.translations[active] = next;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!form) return;
    busy = true;
    invalid = new Set();
    const body = { icon: form.icon, sortOrder: form.sortOrder, translations: form.translations };
    try {
      if (form.id) await unwrap(api.admin.sections[':id'].$put({ param: { id: form.id }, json: body }));
      else
        await unwrap(
          api.admin.sections.$post({ json: { ...body, key: form.key || slugify(form.translations[defaultLocale]?.name ?? '') } }),
        );
      await site.refreshStatus();
      toast.success(i18n.t.app.saved);
      await goto('/sections');
    } catch (e) {
      toast.error(errorText(e));
      invalid = invalidFields(e);
      const firstLocale = [...invalid].map((p) => p.split('.')[1]).find((l) => locales.some((x) => x === l));
      const locale = locales.find((l) => l === firstLocale);
      if (locale) active = locale;
    } finally {
      busy = false;
    }
  }

  const missingTranslation = (locale: Locale) => {
    const t = form?.translations[locale];
    return !t?.name.trim() || !t.description.trim() || !t.slug.trim();
  };
</script>

<form onsubmit={save}>
  <div class="row head">
    <h1 class="grow">{sectionId ? i18n.t.sections.edit : i18n.t.sections.new}</h1>
    {#if form}
      <a class="btn" href="/sections">{i18n.t.app.cancel}</a>
      <button type="submit" class="btn primary" disabled={busy}>{busy ? i18n.t.app.saving : i18n.t.app.save}</button>
    {/if}
  </div>

  {#if !session.isAdmin}
    <div class="alert warning">{i18n.t.app.noPermission}</div>
  {:else if notFound}
    <div class="alert warning">{i18n.t.sections.notFound}</div>
    <a href="/sections">{i18n.t.sections.backToList}</a>
  {:else if error && !form}
    <div class="alert error" role="alert">{error}</div>
  {:else if !form}
    <p class="muted">{i18n.t.app.loading}</p>
  {:else}
    <section class="card">
      <div class="grid-2">
        <div class="field">
          <label for="key">{i18n.t.sections.key}</label>
          <input id="key" bind:value={form.key} disabled={Boolean(form.id)} maxlength="80" aria-invalid={invalid.has('key')} />
          <p class="hint">{i18n.t.sections.keyHint}</p>
        </div>
        <div class="field">
          <label for="order">{i18n.t.sections.order}</label>
          <input id="order" type="number" min="0" max="10000" bind:value={form.sortOrder} />
        </div>
      </div>

      <div class="field">
        <span class="label" id="icon-label">{i18n.t.sections.icon}</span>
        <div class="current-icon" role="group" aria-labelledby="icon-label">
          <span class="preview"><SectionIconView name={form.icon} /></span>
          <code>{form.icon}</code>
          <button
            type="button"
            class="btn"
            onclick={() => {
              iconQuery = '';
              pickingIcon = true;
            }}>{i18n.t.sections.changeIcon}</button
          >
        </div>
      </div>
    </section>

    <section class="card">
      <p class="hint top">{i18n.t.sections.allLocalesRequired}</p>
      <LocaleTabs {locales} bind:active>
        {#snippet badge(locale)}
          {#if missingTranslation(locale)}<span class="badge warning">{i18n.t.settings.missingTranslation}</span>{/if}
        {/snippet}
      </LocaleTabs>
      <div class="field">
        <label for="s-name">{i18n.t.sections.name}</label>
        <input
          id="s-name"
          maxlength="80"
          value={form.translations[active]?.name ?? ''}
          aria-invalid={invalid.has(`translations.${active}.name`)}
          oninput={(event) => setTranslation({ name: event.currentTarget.value })}
        />
      </div>
      <div class="field">
        <label for="s-slug">{i18n.t.sections.slug}</label>
        <input
          id="s-slug"
          maxlength="80"
          value={form.translations[active]?.slug ?? ''}
          disabled={form.lockedLocales.includes(active)}
          aria-invalid={invalid.has(`translations.${active}.slug`)}
          oninput={(event) => {
            if (form) form.touched[active] = true;
            setTranslation({ slug: event.currentTarget.value });
          }}
        />
        {#if form.lockedLocales.includes(active)}<p class="hint">{i18n.t.sections.slugLocked}</p>{/if}
      </div>
      <div class="field">
        <label for="s-description">{i18n.t.sections.description}</label>
        <textarea
          id="s-description"
          rows="3"
          maxlength="300"
          value={form.translations[active]?.description ?? ''}
          aria-invalid={invalid.has(`translations.${active}.description`)}
          oninput={(event) => setTranslation({ description: event.currentTarget.value })}
        ></textarea>
      </div>
    </section>
  {/if}
</form>

<Sheet bind:open={pickingIcon} title={i18n.t.sections.chooseIcon}>
  <!-- Al abrir el panel, el foco va directo a la búsqueda. -->
  <!-- svelte-ignore a11y_autofocus -->
  <input autofocus type="search" class="search" placeholder={i18n.t.sections.searchIcon} aria-label={i18n.t.sections.searchIcon} bind:value={iconQuery} />
  {#if filteredIcons.length === 0}
    <p class="muted">{i18n.t.sections.noIcons}</p>
  {:else}
    <div class="icons" role="listbox" aria-label={i18n.t.sections.chooseIcon}>
      {#each filteredIcons as icon (icon)}
        <button
          type="button"
          role="option"
          aria-selected={form?.icon === icon}
          class={{ icon: true, selected: form?.icon === icon }}
          title={icon}
          onclick={() => chooseIcon(icon)}
        >
          <SectionIconView name={icon} />
          <span class="name">{icon}</span>
        </button>
      {/each}
    </div>
  {/if}
</Sheet>

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .top {
    margin: 0 0 0.75rem;
  }
  .label {
    display: block;
    font-weight: 500;
    margin-bottom: 0.25rem;
  }
  .current-icon {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .preview {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--primary-text);
    background: var(--primary-soft);
  }
  .search {
    margin-bottom: 1rem;
  }
  .icons {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 0.4rem;
  }
  .icon {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    padding: 0.6rem 0.25rem 0.45rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: none;
    cursor: pointer;
    color: var(--muted);
  }
  .icon:hover {
    background: var(--hover);
    color: var(--text);
  }
  .icon.selected {
    border-color: var(--primary);
    color: var(--primary-text);
    background: var(--primary-soft);
  }
  .name {
    font-size: 0.7rem;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
