import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { MEDIA_KINDS } from '../schemas/media.ts';
import { POST_STATUSES } from '../schemas/posts.ts';
import { ADMIN_ROLES } from '../schemas/users.ts';

export { ADMIN_ROLES, MEDIA_KINDS, POST_STATUSES };

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' });

const createdAt = () =>
  timestamp('created_at')
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`);

const updatedAt = () =>
  timestamp('updated_at')
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdateFn(() => new Date());

// ---------------------------------------------------------------------------
// Autenticación (Better Auth). Los nombres de propiedades son los que espera.
// ---------------------------------------------------------------------------

export const adminUsers = sqliteTable('admin_users', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  role: text('role', { enum: ADMIN_ROLES }).notNull().default('EDITOR'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const adminSessions = sqliteTable(
  'admin_sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('admin_sessions_user_id_idx').on(table.userId)],
);

export const adminAccounts = sqliteTable(
  'admin_accounts',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    /** Better Auth define este campo, pero siempre queda vacío: no hay contraseñas. */
    password: text('password'),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('admin_accounts_user_id_idx').on(table.userId)],
);

export const adminVerifications = sqliteTable('admin_verifications', {
  id: id(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const adminRateLimits = sqliteTable('admin_rate_limits', {
  id: id(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
});

// ---------------------------------------------------------------------------
// Contenido
// ---------------------------------------------------------------------------

export const sections = sqliteTable('sections', {
  id: id(),
  key: text('key').notNull().unique(),
  icon: text('icon').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const sectionTranslations = sqliteTable(
  'section_translations',
  {
    id: id(),
    sectionId: text('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull(),
  },
  (table) => [
    uniqueIndex('section_translations_section_locale_uq').on(table.sectionId, table.locale),
    uniqueIndex('section_translations_locale_slug_uq').on(table.locale, table.slug),
  ],
);

export const posts = sqliteTable(
  'posts',
  {
    id: id(),
    sectionId: text('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'restrict' }),
    authorId: text('author_id')
      .notNull()
      .references(() => adminUsers.id, { onDelete: 'restrict' }),
    /** Firma pública del post, texto libre. Si es null, el sitio no muestra autor. */
    author: text('author'),
    coverImage: text('cover_image'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('posts_section_id_idx').on(table.sectionId)],
);

export const postTranslations = sqliteTable(
  'post_translations',
  {
    id: id(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    excerpt: text('excerpt').notNull(),
    /** Markdown. */
    content: text('content').notNull(),
    coverAlt: text('cover_alt'),
    status: text('status', { enum: POST_STATUSES }).notNull().default('DRAFT'),
    publishedAt: timestamp('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('post_translations_post_locale_uq').on(table.postId, table.locale),
    uniqueIndex('post_translations_locale_slug_uq').on(table.locale, table.slug),
    index('post_translations_locale_status_published_idx').on(
      table.locale,
      table.status,
      table.publishedAt,
    ),
  ],
);

/** Una sola fila. `data` es JSON validado con `siteSettingsSchema`. */
export const siteSettings = sqliteTable('site_settings', {
  id: text('id').primaryKey(),
  data: text('data', { mode: 'json' }).notNull(),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by').references(() => adminUsers.id),
});

export const media = sqliteTable('media', {
  id: id(),
  key: text('key').notNull().unique(),
  kind: text('kind', { enum: MEDIA_KINDS }).notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  size: integer('size').notNull(),
  uploadedBy: text('uploaded_by')
    .notNull()
    .references(() => adminUsers.id, { onDelete: 'restrict' }),
  createdAt: createdAt(),
});

export const pagesBuilds = sqliteTable(
  'pages_builds',
  {
    /** El ID del despliegue en Cloudflare. */
    id: text('id').primaryKey(),
    projectName: text('project_name').notNull(),
    trigger: text('trigger').notNull(),
    status: text('status').notNull(),
    isSkipped: integer('is_skipped', { mode: 'boolean' }).notNull().default(false),
    createdAt: timestamp('created_at').notNull(),
  },
  (table) => [index('pages_builds_created_at_idx').on(table.createdAt)],
);

/** Una sola fila. */
export const siteState = sqliteTable('site_state', {
  id: text('id').primaryKey(),
  lastChangedAt: timestamp('last_changed_at'),
  lastPublishedAt: timestamp('last_published_at'),
  lastPublishedBy: text('last_published_by').references(() => adminUsers.id),
  /** Última sincronización del contador de compilaciones (no se repite antes de 30 s). */
  buildsSyncedAt: timestamp('builds_synced_at'),
});

/** ID fijo de las tablas de una sola fila (`site_settings`, `site_state`). */
export const SINGLETON_ID = 'site';
