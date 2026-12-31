<script lang="ts">
  import { LOCALE_CODES, type Locale } from '@repo/shared/locales';
  import type { SiteSettings } from '@repo/shared/schemas';
  import { api, mediaUrl, unwrap } from '#lib/api.ts';
  import ImageField from '#lib/components/ImageField.svelte';
  import LocaleTabs from '#lib/components/LocaleTabs.svelte';
  import { errorText, invalidFields } from '#lib/errors.ts';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { site } from '#lib/site.svelte.ts';

  const LOCALIZED = ['siteName', 'shortName', 'tagline', 'badge', 'description', 'footerText'] as const;
  type LocalizedField = (typeof LOCALIZED)[number];
  const REQUIRED: readonly LocalizedField[] = ['siteName', 'shortName', 'description'];
  const MAX: Record<LocalizedField, number> = {
    siteName: 80,
    shortName: 30,
    tagline: 160,
    badge: 60,
    description: 300,
    footerText: 300,
  };

  /** Formulario: los campos opcionales vacíos son '' o null y se quitan al guardar. */
  type Form = Omit<SiteSettings, LocalizedField | 'logo' | 'favicon' | 'ogImage' | 'contactEmail' | 'copyrightHolder'> & {
    [K in LocalizedField]: Partial<Record<Locale, string>>;
  } & {
    logo: string | null;
    favicon: string | null;
    ogImage: string | null;
    contactEmail: string;
    copyrightHolder: string;
  };

  let form = $state<Form | null>(null);
  let savedLocales = $state<Locale[]>([]);
  let firstPublished = $state(false);
  let missingSections = $state<Partial<Record<string, string[]>>>({});
  let active = $state<Locale>('es');
  let error = $state('');
  let notice = $state('');
  let invalid = $state<Set<string>>(new Set());
  let busy = $state(false);

  const timeZones = ['UTC', ...Intl.supportedValuesOf('timeZone').filter((zone) => zone !== 'UTC')];

  function toForm(settings: SiteSettings): Form {
    return {
      ...settings,
      siteName: { ...settings.siteName },
      shortName: { ...settings.shortName },
      description: { ...settings.description },
      tagline: { ...settings.tagline },
      badge: { ...settings.badge },
      footerText: { ...settings.footerText },
      logo: settings.logo ?? null,
      favicon: settings.favicon ?? null,
      ogImage: settings.ogImage ?? null,
      contactEmail: settings.contactEmail ?? '',
      copyrightHolder: settings.copyrightHolder ?? '',
      socialLinks: settings.socialLinks.map((link) => ({ ...link })),
      regionalFormats: { ...settings.regionalFormats },
      enabledLocales: [...settings.enabledLocales],
    };
  }

  function clean(text: Partial<Record<Locale, string>>): Partial<Record<Locale, string>> {
    return Object.fromEntries(Object.entries(text).filter(([, value]) => value?.trim()));
  }

  function toSettings(f: Form) {
    const optionalText = (value: Partial<Record<Locale, string>>) => {
      const cleaned = clean(value);
      return Object.keys(cleaned).length > 0 ? cleaned : undefined;
    };
    return {
      ...f,
      siteName: clean(f.siteName),
      shortName: clean(f.shortName),
      description: clean(f.description),
      tagline: optionalText(f.tagline),
      badge: optionalText(f.badge),
      footerText: optionalText(f.footerText),
      logo: f.logo ?? undefined,
      favicon: f.favicon ?? undefined,
      ogImage: f.ogImage ?? undefined,
      contactEmail: f.contactEmail.trim() || undefined,
      copyrightHolder: f.copyrightHolder.trim() || undefined,
      socialLinks: f.socialLinks.filter((link) => link.network.trim() && link.url.trim()),
      // Los idiomas activos se guardan en el orden de locales.ts.
      enabledLocales: LOCALE_CODES.filter((code) => f.enabledLocales.includes(code)),
    };
  }

  async function load() {
    try {
      const result = await unwrap(api.admin.settings.$get());
      form = toForm(result.settings as SiteSettings);
      savedLocales = [...result.settings.enabledLocales];
      firstPublished = result.firstPublished;
      missingSections = result.missingSectionTranslations;
      active = form.defaultLocale;
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    if (session.isAdmin) load();
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!form) return;
    busy = true;
    error = '';
    notice = '';
    invalid = new Set();
    try {
      const result = await unwrap(api.admin.settings.$put({ json: toSettings(form) }));
      const settings = result.settings as SiteSettings;
      form = toForm(settings);
      savedLocales = [...settings.enabledLocales];
      site.setSettings(settings);
      await site.refreshStatus();
      notice = i18n.t.app.saved;
    } catch (e) {
      error = errorText(e);
      invalid = invalidFields(e);
    } finally {
      busy = false;
    }
  }

  function toggleLocale(locale: Locale, on: boolean) {
    if (!form) return;
    form.enabledLocales = on ? [...form.enabledLocales, locale] : form.enabledLocales.filter((l) => l !== locale);
    if (!form.enabledLocales.includes(form.defaultLocale) && form.enabledLocales[0]) {
      form.defaultLocale = form.enabledLocales[0];
    }
    if (!form.enabledLocales.includes(active)) active = form.defaultLocale;
  }

  /** Relación de contraste WCAG del color con texto blanco. */
  function contrastWithWhite(hex: string): number {
    const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 1.05 / (luminance + 0.05);
  }

  const tabs = $derived(form ? LOCALE_CODES.filter((code) => form?.enabledLocales.includes(code)) : []);
  const missingIn = (locale: Locale) =>
    form ? LOCALIZED.some((field) => form?.[field][form.defaultLocale]?.trim() && !form[field][locale]?.trim()) : false;
  const primaryContrast = $derived(form && /^#[0-9a-f]{6}$/i.test(form.colorPrimary) ? contrastWithWhite(form.colorPrimary) : 21);
  const accentContrast = $derived(form && /^#[0-9a-f]{6}$/i.test(form.colorAccent) ? contrastWithWhite(form.colorAccent) : 21);
  const previewName = $derived(form ? (form.siteName[active] || form.siteName[form.defaultLocale] || '') : '');
  const previewTagline = $derived(form ? (form.tagline[active] || form.tagline[form.defaultLocale] || '') : '');
  const previewBadge = $derived(form ? (form.badge[active] || form.badge[form.defaultLocale] || '') : '');
</script>

<h1>{i18n.t.settings.title}</h1>

{#if !session.isAdmin}
  <div class="alert warning">{i18n.t.app.noPermission}</div>
{:else if !form}
  {#if error}<div class="alert error">{error}</div>{:else}<p class="muted">{i18n.t.app.loading}</p>{/if}
{:else}
  <p class="hint">{i18n.t.settings.publishHint}</p>
  <form onsubmit={save}>
    <section class="card">
      <h2>{i18n.t.settings.preview}</h2>
      <div class="preview" style:background={form.colorPrimary}>
        {#if form.logo}<img src={mediaUrl(form.logo)} alt="" />{/if}
        <div>
          <strong>{previewName}</strong>
          {#if previewTagline}<span>{previewTagline}</span>{/if}
        </div>
        {#if previewBadge}<span class="preview-badge" style:background={form.colorAccent}>{previewBadge}</span>{/if}
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.identity}</h2>
      <p class="hint">{i18n.t.settings.fallbackHint}</p>
      <LocaleTabs locales={tabs} bind:active>
        {#snippet badge(locale)}
          {#if missingIn(locale)}<span class="badge warning">{i18n.t.settings.missingTranslation}</span>{/if}
        {/snippet}
      </LocaleTabs>
      {#each ['siteName', 'shortName', 'tagline', 'badge', 'description'] as const as field (field)}
        {@render localizedField(field)}
      {/each}
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.images}</h2>
      <div class="grid-2">
        <ImageField label={i18n.t.settings.fields.logo} bind:value={form.logo} />
        <ImageField label={i18n.t.settings.fields.favicon} bind:value={form.favicon} />
        <ImageField label={i18n.t.settings.fields.ogImage} bind:value={form.ogImage} />
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.colors}</h2>
      <div class="grid-2">
        {@render colorField('colorPrimary', primaryContrast)}
        {@render colorField('colorAccent', accentContrast)}
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.languages}</h2>
      <fieldset class="field">
        <legend>{i18n.t.settings.fields.enabledLocales}</legend>
        {#each LOCALE_CODES as locale (locale)}
          <label class="check">
            <input
              type="checkbox"
              checked={form.enabledLocales.includes(locale)}
              disabled={form.enabledLocales.length === 1 && form.enabledLocales.includes(locale)}
              onchange={(event) => toggleLocale(locale, event.currentTarget.checked)}
            />
            {localeName(locale)}
          </label>
          {#if form.enabledLocales.includes(locale) && !savedLocales.includes(locale) && missingSections[locale]?.length}
            <div class="alert warning">
              {i18n.t.settings.missingSections(localeName(locale), missingSections[locale]?.join(', ') ?? '')}
            </div>
          {/if}
          {#if !form.enabledLocales.includes(locale) && savedLocales.includes(locale)}
            <div class="alert warning">{i18n.t.settings.deactivateWarning(localeName(locale))}</div>
          {/if}
        {/each}
      </fieldset>
      <div class="grid-2">
        <div class="field">
          <label for="defaultLocale">{i18n.t.settings.fields.defaultLocale}</label>
          <select id="defaultLocale" bind:value={form.defaultLocale} disabled={firstPublished}>
            {#each tabs as locale (locale)}<option value={locale}>{localeName(locale)}</option>{/each}
          </select>
          {#if firstPublished}<p class="hint">{i18n.t.settings.defaultLocaleLocked}</p>{/if}
        </div>
        {#each tabs as locale (locale)}
          <div class="field">
            <label for="format-{locale}">{i18n.t.settings.fields.regionalFormats} · {localeName(locale)}</label>
            <input
              id="format-{locale}"
              value={form.regionalFormats[locale] ?? ''}
              aria-invalid={invalid.has(`regionalFormats.${locale}`)}
              oninput={(event) => form && (form.regionalFormats[locale] = event.currentTarget.value)}
            />
          </div>
        {/each}
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.region}</h2>
      <div class="field">
        <label for="timeZone">{i18n.t.settings.fields.timeZone}</label>
        <select id="timeZone" bind:value={form.timeZone}>
          {#each timeZones as zone (zone)}<option value={zone}>{zone}</option>{/each}
        </select>
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.home}</h2>
      <div class="grid-2">
        <div class="field">
          <label for="latest">{i18n.t.settings.fields.latestPostsCount}</label>
          <input id="latest" type="number" min="1" max="24" bind:value={form.latestPostsCount} />
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={form.showSections} />
          {i18n.t.settings.fields.showSections}
        </label>
      </div>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.contact}</h2>
      <div class="field">
        <label for="contactEmail">{i18n.t.settings.fields.contactEmail}</label>
        <input id="contactEmail" type="email" bind:value={form.contactEmail} aria-invalid={invalid.has('contactEmail')} />
      </div>
      <fieldset class="field">
        <legend>{i18n.t.settings.fields.socialLinks}</legend>
        {#each form.socialLinks as link, index (index)}
          <div class="row link">
            <input bind:value={link.network} placeholder={i18n.t.settings.fields.network} aria-label={i18n.t.settings.fields.network} maxlength="40" />
            <input
              class="grow"
              type="url"
              bind:value={link.url}
              placeholder="https://"
              aria-label={i18n.t.settings.fields.url}
              aria-invalid={invalid.has(`socialLinks.${index}.url`)}
            />
            <button type="button" class="btn small" onclick={() => form?.socialLinks.splice(index, 1)}>{i18n.t.media.remove}</button>
          </div>
        {/each}
        {#if form.socialLinks.length < 12}
          <button type="button" class="btn small" onclick={() => form?.socialLinks.push({ network: '', url: '' })}>
            {i18n.t.settings.addLink}
          </button>
        {/if}
      </fieldset>
    </section>

    <section class="card">
      <h2>{i18n.t.settings.groups.footer}</h2>
      <LocaleTabs locales={tabs} bind:active />
      {@render localizedField('footerText')}
      <div class="field">
        <label for="copyright">{i18n.t.settings.fields.copyrightHolder}</label>
        <input id="copyright" maxlength="120" bind:value={form.copyrightHolder} placeholder={previewName} />
      </div>
    </section>

    {#if error}<div class="alert error" role="alert">{error}</div>{/if}
    {#if notice}<div class="alert success" role="status">{notice}</div>{/if}
    <div class="save">
      <button type="submit" class="btn primary" disabled={busy}>{busy ? i18n.t.app.saving : i18n.t.app.save}</button>
    </div>
  </form>
{/if}

{#snippet localizedField(field: LocalizedField)}
  {#if form}
    <div class="field">
      <label for="{field}-{active}">
        {i18n.t.settings.fields[field]}
        {#if REQUIRED.includes(field) && active === form.defaultLocale}*{/if}
      </label>
      {#if field === 'description' || field === 'footerText'}
        <textarea
          id="{field}-{active}"
          rows="2"
          maxlength={MAX[field]}
          value={form[field][active] ?? ''}
          aria-invalid={invalid.has(`${field}.${active}`)}
          oninput={(event) => form && (form[field][active] = event.currentTarget.value)}
        ></textarea>
      {:else}
        <input
          id="{field}-{active}"
          maxlength={MAX[field]}
          value={form[field][active] ?? ''}
          placeholder={active !== form.defaultLocale ? (form[field][form.defaultLocale] ?? '') : ''}
          aria-invalid={invalid.has(`${field}.${active}`)}
          oninput={(event) => form && (form[field][active] = event.currentTarget.value)}
        />
      {/if}
      {#if active !== form.defaultLocale && form[field][form.defaultLocale]?.trim() && !form[field][active]?.trim()}
        <p class="hint warn">{i18n.t.settings.missingTranslation}</p>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet colorField(field: 'colorPrimary' | 'colorAccent', contrast: number)}
  {#if form}
    <div class="field">
      <label for={field}>{i18n.t.settings.fields[field]}</label>
      <div class="row">
        <input type="color" bind:value={form[field]} aria-label={i18n.t.settings.fields[field]} />
        <input id={field} class="grow" bind:value={form[field]} maxlength="7" aria-invalid={invalid.has(field)} />
      </div>
      {#if contrast < 4.5}
        <p class="hint warn">{i18n.t.settings.lowContrast(contrast.toFixed(1))}</p>
      {/if}
    </div>
  {/if}
{/snippet}

<style>
  .preview {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 1rem 1.25rem;
    border-radius: 6px;
    color: #fff;
  }
  .preview img {
    max-height: 40px;
    max-width: 120px;
    object-fit: contain;
    background: rgb(255 255 255 / 0.9);
    border-radius: 4px;
    padding: 2px;
  }
  .preview div {
    display: grid;
    flex: 1;
  }
  .preview-badge {
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    font-size: 0.85rem;
  }
  fieldset {
    border: none;
    padding: 0;
    margin: 0 0 1rem;
  }
  legend {
    font-weight: 500;
    margin-bottom: 0.4rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 400;
    margin-bottom: 0.4rem;
  }
  .link {
    margin-bottom: 0.5rem;
    flex-wrap: nowrap;
  }
  .link input:first-child {
    width: 160px;
  }
  input[type='color'] {
    width: 44px;
    height: 36px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .warn {
    color: var(--warning);
  }
  .save {
    position: sticky;
    bottom: 0;
    padding: 0.75rem 0;
    background: var(--bg);
  }
</style>
