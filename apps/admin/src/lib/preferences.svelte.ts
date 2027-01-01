/**
 * Preferencias de cada persona en este navegador: tema, menú plegado y vista del
 * editor de posts. El idioma
 * vive en `i18n.svelte.ts`. Se guardan en localStorage; `app.html` lee las mismas
 * claves antes de pintar la página para que no parpadee el tema.
 */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const EDITOR_MODES = ['visual', 'markdown'] as const;
export type EditorMode = (typeof EDITOR_MODES)[number];

const THEME_KEY = 'panel-theme';
const SIDEBAR_KEY = 'panel-sidebar-collapsed';
const EDITOR_KEY = 'panel-editor-mode';

function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

const storedTheme = localStorage.getItem(THEME_KEY);
let theme = $state<Theme>(isTheme(storedTheme) ? storedTheme : 'system');
let sidebarCollapsed = $state(localStorage.getItem(SIDEBAR_KEY) === 'true');
// La vista visual es la predeterminada; se recuerda si alguien prefiere Markdown.
let editorMode = $state<EditorMode>(localStorage.getItem(EDITOR_KEY) === 'markdown' ? 'markdown' : 'visual');

function applyTheme(value: Theme) {
  const root = document.documentElement;
  if (value === 'system') delete root.dataset.theme;
  else root.dataset.theme = value;
}

applyTheme(theme);

export const preferences = {
  get theme() {
    return theme;
  },
  set theme(value: Theme) {
    theme = value;
    localStorage.setItem(THEME_KEY, value);
    applyTheme(value);
  },
  get sidebarCollapsed() {
    return sidebarCollapsed;
  },
  set sidebarCollapsed(value: boolean) {
    sidebarCollapsed = value;
    localStorage.setItem(SIDEBAR_KEY, String(value));
  },
  get editorMode() {
    return editorMode;
  },
  set editorMode(value: EditorMode) {
    editorMode = value;
    localStorage.setItem(EDITOR_KEY, value);
  },
};
