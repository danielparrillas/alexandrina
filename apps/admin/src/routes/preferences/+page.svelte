<script lang="ts">
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { LOCALE_CODES } from '@repo/shared/locales';
  import type { Component } from 'svelte';
  import { i18n, localeName } from '#lib/i18n.svelte.ts';
  import { preferences, THEMES, type Theme } from '#lib/preferences.svelte.ts';

  const themeIcons: Record<Theme, Component> = { system: Monitor, light: Sun, dark: Moon };
</script>

<h1>{i18n.t.preferences.title}</h1>
<p class="muted intro">{i18n.t.preferences.intro}</p>

<section class="card">
  <div class="field">
    <label for="language">{i18n.t.preferences.language}</label>
    <select
      id="language"
      class="narrow"
      value={i18n.locale}
      onchange={(event) => {
        const value = event.currentTarget.value;
        const locale = LOCALE_CODES.find((code) => code === value);
        if (locale) i18n.locale = locale;
      }}
    >
      {#each LOCALE_CODES as code (code)}<option value={code}>{localeName(code)}</option>{/each}
    </select>
  </div>

  <fieldset>
    <legend>{i18n.t.preferences.theme}</legend>
    <div class="themes">
      {#each THEMES as theme (theme)}
        {@const Icon = themeIcons[theme]}
        <label class={{ theme: true, selected: preferences.theme === theme }}>
          <input
            type="radio"
            name="theme"
            class="visually-hidden"
            value={theme}
            checked={preferences.theme === theme}
            onchange={() => (preferences.theme = theme)}
          />
          <Icon size={20} />
          {i18n.t.preferences.themes[theme]}
        </label>
      {/each}
    </div>
  </fieldset>
</section>

<style>
  .intro {
    margin-top: -0.5rem;
  }
  .card {
    max-width: 560px;
  }
  .narrow {
    max-width: 260px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
  }
  legend {
    font-weight: 500;
    margin-bottom: 0.4rem;
    padding: 0;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 0.5rem;
  }
  .theme {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    padding: 0.7rem 0.85rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    cursor: pointer;
    font-weight: 400;
  }
  .theme:hover {
    background: var(--hover);
  }
  .theme.selected {
    border-color: var(--primary);
    color: var(--primary-text);
    font-weight: 600;
  }
  .theme:focus-within {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
</style>
