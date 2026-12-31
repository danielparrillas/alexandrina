<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import type { Locale } from '@repo/shared/locales';
  import { SECTION_ICONS, type SectionIcon } from '@repo/shared/icons';
  import type { InferResponseType } from 'hono/client';
  import { api, unwrap } from '#lib/api.ts';
  import Dialog from '#lib/components/Dialog.svelte';
  import LocaleTabs from '#lib/components/LocaleTabs.svelte';
  import SectionIconView from '#lib/components/SectionIconView.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n } from '#lib/i18n.svelte.ts';
  import { slugify } from '#lib/posts.ts';
  import { session } from '#lib/session.svelte.ts';
  import { localized, site } from '#lib/site.svelte.ts';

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

  let sections = $state<Section[]>([]);
  let error = $state('');
  let formError = $state('');
  let form = $state<Form | null>(null);
  let active = $state<Locale>('es');
  let invalid = $state<Set<string>>(new Set());
  let toDelete = $state<Section | null>(null);
  let busy = $state(false);

  const locales = $derived<Locale[]>(site.settings?.enabledLocales ?? []);
  const defaultLocale = $derived<Locale>(site.settings?.defaultLocale ?? 'es');

  async function load() {
    try {
      sections = (await unwrap(api.admin.sections.$get())).items;
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    if (session.isAdmin) load();
  });

  function isSectionIcon(value: string): value is SectionIcon {
    return (SECTION_ICONS as readonly string[]).includes(value);
  }

  function name(section: Section): string {
    return localized(
      Object.fromEntries(Object.entries(section.translations).map(([l, t]) => [l, t.name])),
      defaultLocale,
    );
  }

  function open(section: Section | null) {
    formError = '';
    invalid = new Set();
    active = defaultLocale;
    const translations: Partial<Record<Locale, Translation>> = {};
    for (const locale of locales) {
      const t = section?.translations[locale];
      translations[locale] = t ? { ...t } : { slug: '', name: '', description: '' };
    }
    form = {
      id: section?.id ?? null,
      key: section?.key ?? '',
      icon: section && isSectionIcon(section.icon) ? section.icon : 'folder',
      sortOrder: section?.sortOrder ?? sections.length,
      translations,
      lockedLocales: section?.lockedLocales ?? [],
      touched: Object.fromEntries(locales.map((l) => [l, Boolean(section?.translations[l])])),
    };
  }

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
    formError = '';
    invalid = new Set();
    const body = { icon: form.icon, sortOrder: form.sortOrder, translations: form.translations };
    try {
      if (form.id) await unwrap(api.admin.sections[':id'].$put({ param: { id: form.id }, json: body }));
      else await unwrap(api.admin.sections.$post({ json: { ...body, key: form.key || slugify(form.translations[defaultLocale]?.name ?? '') } }));
      form = null;
      await load();
      await site.refreshStatus();
    } catch (e) {
      formError = errorText(e);
      invalid = invalidFields(e);
      const firstLocale = [...invalid].map((p) => p.split('.')[1]).find((l) => locales.some((x) => x === l));
      const locale = locales.find((l) => l === firstLocale);
      if (locale) active = locale;
    } finally {
      busy = false;
    }
  }

  async function remove() {
    const section = toDelete;
    toDelete = null;
    if (!section) return;
    try {
      await unwrap(api.admin.sections[':id'].$delete({ param: { id: section.id } }));
      await load();
      await site.refreshStatus();
    } catch (e) {
      error = errorText(e);
    }
  }

  const missingTranslation = (locale: Locale) => {
    const t = form?.translations[locale];
    return !t?.name.trim() || !t.description.trim() || !t.slug.trim();
  };
</script>

<div class="row head">
  <h1 class="grow">{i18n.t.sections.title}</h1>
  {#if session.isAdmin}
    <button type="button" class="btn primary" onclick={() => open(null)}><Plus size={16} /> {i18n.t.sections.new}</button>
  {/if}
</div>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else}
  {#if error}<div class="alert error" role="alert">{error}</div>{/if}
  {#if sections.length === 0}
    <p class="muted">{i18n.t.sections.empty}</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>{i18n.t.sections.icon}</th>
          <th>{i18n.t.sections.name}</th>
          <th>{i18n.t.sections.key}</th>
          <th>{i18n.t.sections.order}</th>
          <th></th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each sections as section (section.id)}
          {@render row(section)}
        {/each}
      </tbody>
    </table>
  {/if}
{/if}

{#snippet row(section: Section)}
  <tr>
    <td><SectionIconView name={section.icon} /></td>
    <td>{name(section)}</td>
    <td><code>{section.key}</code></td>
    <td>{section.sortOrder}</td>
    <td class="muted">{i18n.t.sections.posts(section.postCount)}</td>
    <td class="actions">
      <button type="button" class="btn small" onclick={() => open(section)}>{i18n.t.app.edit}</button>
      <button type="button" class="btn small danger" onclick={() => (toDelete = section)}>{i18n.t.app.delete}</button>
    </td>
  </tr>
{/snippet}

<Dialog open={form !== null} title={form?.id ? i18n.t.app.edit : i18n.t.sections.new} wide>
  {#if form}
    <form id="section-form" onsubmit={save}>
      {#if formError}<div class="alert error" role="alert">{formError}</div>{/if}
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

      <fieldset class="field icons">
        <legend>{i18n.t.sections.icon}</legend>
        {#each SECTION_ICONS as icon (icon)}
          {@render iconOption(icon)}
        {/each}
      </fieldset>

      <p class="hint">{i18n.t.sections.allLocalesRequired}</p>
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
    </form>
  {/if}
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (form = null)}>{i18n.t.app.cancel}</button>
    <button type="submit" form="section-form" class="btn primary" disabled={busy}>{i18n.t.app.save}</button>
  {/snippet}
</Dialog>

{#snippet iconOption(icon: SectionIcon)}
  <label class={{ icon: true, selected: form?.icon === icon }} title={icon}>
    <input type="radio" name="icon" value={icon} checked={form?.icon === icon} onchange={() => form && (form.icon = icon)} class="visually-hidden" />
    <SectionIconView name={icon} />
    <span class="visually-hidden">{icon}</span>
  </label>
{/snippet}

<Dialog open={toDelete !== null} title={i18n.t.app.delete}>
  <p>{toDelete ? i18n.t.sections.deleteConfirm(name(toDelete)) : ''}</p>
  {#snippet actions()}
    <button type="button" class="btn" onclick={() => (toDelete = null)}>{i18n.t.app.cancel}</button>
    <button type="button" class="btn primary" onclick={remove}>{i18n.t.app.delete}</button>
  {/snippet}
</Dialog>

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .actions {
    text-align: right;
    white-space: nowrap;
  }
  .icons {
    display: grid;
    grid-template-columns: repeat(auto-fill, 40px);
    gap: 0.35rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.5rem;
  }
  .icons legend {
    font-weight: 500;
    padding: 0 0.25rem;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--border);
    border-radius: 6px;
    cursor: pointer;
    margin: 0;
    color: var(--muted);
  }
  .icon.selected {
    border-color: var(--primary);
    color: var(--primary);
    background: var(--bg);
  }
  .icon:focus-within {
    outline: 2px solid var(--primary);
  }
</style>
