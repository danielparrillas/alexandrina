import { isDeepStrictEqual } from 'node:util';
import { SINGLETON_ID } from '@repo/shared/db';
import { isLocale, type Locale } from '@repo/shared/locales';
import {
  readSiteSettings,
  siteSettingsSchema,
  type SectionTranslationInput,
  type SiteImport,
  type SiteSettings,
} from '@repo/shared/schemas';
import { d1, type Statement, type Target } from './cf.ts';

/** `key` de la sección que crea `db:seed`. */
export const SEED_SECTION_KEY = 'general';

type ExistingSection = {
  id: string;
  key: string;
  icon: string;
  sortOrder: number;
  postCount: number;
  translations: Map<Locale, SectionTranslationInput & { publishedPosts: number }>;
};

type CurrentState = {
  settings: SiteSettings;
  hasSettingsRow: boolean;
  firstPublished: boolean;
  sections: Map<string, ExistingSection>;
};

export type ImportPlan = {
  summary: string[];
  notes: string[];
  errors: string[];
  statements: Statement[];
};

async function readCurrentState(target: Target): Promise<CurrentState> {
  const [settingsRows, stateRows, sectionRows, translationRows] = await d1(target, [
    { sql: 'SELECT data FROM site_settings WHERE id = ?', params: [SINGLETON_ID] },
    { sql: 'SELECT last_published_at AS lastPublishedAt FROM site_state WHERE id = ?', params: [SINGLETON_ID] },
    {
      sql: `SELECT s.id, s.key, s.icon, s.sort_order AS sortOrder,
                   (SELECT count(*) FROM posts p WHERE p.section_id = s.id) AS postCount
            FROM sections s`,
    },
    {
      sql: `SELECT t.section_id AS sectionId, t.locale, t.slug, t.name, t.description,
                   (SELECT count(*) FROM posts p
                      JOIN post_translations pt ON pt.post_id = p.id
                     WHERE p.section_id = t.section_id AND pt.locale = t.locale
                       AND pt.status = 'PUBLISHED') AS publishedPosts
            FROM section_translations t`,
    },
  ]);

  const settingsRow = settingsRows?.[0];
  const sections = new Map<string, ExistingSection>();
  const byId = new Map<string, ExistingSection>();
  for (const row of sectionRows ?? []) {
    const section: ExistingSection = {
      id: String(row.id),
      key: String(row.key),
      icon: String(row.icon),
      sortOrder: Number(row.sortOrder),
      postCount: Number(row.postCount),
      translations: new Map(),
    };
    sections.set(section.key, section);
    byId.set(section.id, section);
  }
  for (const row of translationRows ?? []) {
    const locale = String(row.locale);
    const section = byId.get(String(row.sectionId));
    if (!section || !isLocale(locale)) continue;
    section.translations.set(locale, {
      slug: String(row.slug),
      name: String(row.name),
      description: String(row.description),
      publishedPosts: Number(row.publishedPosts),
    });
  }

  return {
    settings: readSiteSettings(settingsRow ? JSON.parse(String(settingsRow.data)) : {}),
    hasSettingsRow: Boolean(settingsRow),
    firstPublished: stateRows?.[0]?.lastPublishedAt != null,
    sections,
  };
}

/**
 * Calcula qué cambiaría al importar el archivo, sin escribir nada. Nunca borra
 * secciones ni toca posts; solo elimina la sección del seed si no tiene posts
 * y el archivo no la incluye.
 */
export async function planImport(target: Target, file: SiteImport): Promise<ImportPlan> {
  const current = await readCurrentState(target);
  const summary: string[] = [];
  const notes: string[] = [];
  const errors: string[] = [];
  const statements: Statement[] = [];
  const now = Date.now();

  // --- Configuración ------------------------------------------------------
  const merged = siteSettingsSchema.safeParse({ ...current.settings, ...file.settings });
  let nextSettings = current.settings;
  if (!merged.success) {
    for (const issue of merged.error.issues) {
      errors.push(`Configuración: ${issue.path.join('.')}: ${issue.message}`);
    }
  } else {
    nextSettings = merged.data;
    const changed = (Object.keys(file.settings) as (keyof SiteSettings)[]).filter(
      (field) => !isDeepStrictEqual(current.settings[field], nextSettings[field]),
    );
    if (current.firstPublished && nextSettings.defaultLocale !== current.settings.defaultLocale) {
      errors.push('El idioma principal no se puede cambiar después de la primera publicación del sitio.');
    }
    if (changed.length > 0 || !current.hasSettingsRow) {
      summary.push(
        changed.length > 0
          ? `Configuración: se actualizan ${changed.join(', ')}`
          : 'Configuración: se crea con los valores por defecto',
      );
      statements.push({
        sql: `INSERT INTO site_settings (id, data, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        params: [SINGLETON_ID, JSON.stringify(nextSettings), now],
      });
    }
  }

  // --- Secciones ----------------------------------------------------------
  /** Estado final de cada sección (slug por idioma), para validar idiomas y slugs. */
  const finalSections = new Map<string, Map<Locale, string>>();
  for (const [key, section] of current.sections) {
    finalSections.set(key, new Map([...section.translations].map(([locale, t]) => [locale, t.slug])));
  }

  const fileKeys = new Set(file.sections.map((section) => section.key));
  const seedSection = current.sections.get(SEED_SECTION_KEY);
  if (seedSection && !fileKeys.has(SEED_SECTION_KEY)) {
    if (seedSection.postCount === 0) {
      summary.push(`Sección "${SEED_SECTION_KEY}": se elimina (es la del seed y no tiene posts)`);
      statements.push({ sql: 'DELETE FROM sections WHERE id = ?', params: [seedSection.id] });
      finalSections.delete(SEED_SECTION_KEY);
    } else {
      notes.push(`Sección "${SEED_SECTION_KEY}": se conserva porque tiene ${seedSection.postCount} post(s)`);
    }
  }

  for (const input of file.sections) {
    const existing = current.sections.get(input.key);
    const changes: string[] = [];
    if (!existing) {
      changes.push('se crea');
    } else {
      if (existing.icon !== input.icon) changes.push(`icono ${existing.icon} → ${input.icon}`);
      if (existing.sortOrder !== input.sortOrder) changes.push(`orden ${existing.sortOrder} → ${input.sortOrder}`);
    }
    if (changes.length > 0) {
      statements.push({
        sql: `INSERT INTO sections (id, key, icon, sort_order) VALUES (?, ?, ?, ?)
              ON CONFLICT(key) DO UPDATE SET icon = excluded.icon, sort_order = excluded.sort_order`,
        params: [crypto.randomUUID(), input.key, input.icon, input.sortOrder],
      });
    }

    const finalSlugs = finalSections.get(input.key) ?? new Map<Locale, string>();
    const translations = Object.entries(input.translations) as [Locale, SectionTranslationInput][];
    for (const [locale, translation] of translations) {
      const before = existing?.translations.get(locale);
      let slug = translation.slug;
      if (before && before.slug !== slug && before.publishedPosts > 0) {
        notes.push(
          `Sección "${input.key}" (${locale}): se conserva el slug "${before.slug}" porque tiene posts publicados; el archivo pide "${slug}"`,
        );
        slug = before.slug;
      }
      const unchanged =
        before !== undefined &&
        before.slug === slug &&
        before.name === translation.name &&
        before.description === translation.description;
      if (!unchanged) {
        changes.push(before ? `traducción ${locale} actualizada` : `traducción ${locale} creada`);
        statements.push({
          sql: `INSERT INTO section_translations (id, section_id, locale, slug, name, description)
                VALUES (?, (SELECT id FROM sections WHERE key = ?), ?, ?, ?, ?)
                ON CONFLICT(section_id, locale) DO UPDATE SET
                  slug = excluded.slug, name = excluded.name, description = excluded.description`,
          params: [crypto.randomUUID(), input.key, locale, slug, translation.name, translation.description],
        });
      }
      finalSlugs.set(locale, slug);
    }
    finalSections.set(input.key, finalSlugs);
    if (changes.length > 0) summary.push(`Sección "${input.key}": ${changes.join(', ')}`);
  }

  // --- Validación del estado final ---------------------------------------
  for (const locale of nextSettings.enabledLocales) {
    const missing = [...finalSections].filter(([, slugs]) => !slugs.has(locale)).map(([key]) => key);
    if (missing.length > 0) {
      errors.push(`El idioma "${locale}" está activo, pero estas secciones no lo tienen: ${missing.join(', ')}`);
    }
  }
  const slugOwners = new Map<string, string>();
  for (const [key, slugs] of finalSections) {
    for (const [locale, slug] of slugs) {
      const id = `${locale}/${slug}`;
      const owner = slugOwners.get(id);
      if (owner) errors.push(`El slug "${slug}" (${locale}) se repite en "${owner}" y "${key}"`);
      slugOwners.set(id, key);
    }
  }

  if (statements.length > 0) {
    statements.push({
      sql: `INSERT INTO site_state (id, last_changed_at) VALUES (?, ?)
            ON CONFLICT(id) DO UPDATE SET last_changed_at = excluded.last_changed_at`,
      params: [SINGLETON_ID, now],
    });
  }

  return { summary, notes, errors, statements };
}
