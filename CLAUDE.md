# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A generic, multilingual (es/en) publishing platform: a static public site, a SPA admin panel and an API, all on Cloudflare. It is installed once per client (own D1, R2, Pages projects and domains; no `tenantId`). All docs, UI text, code comments and commit messages are in **Spanish** — keep new ones in Spanish. `README.md` covers local setup, onboarding a client, Google OAuth, the first admin and the production deploy order.

## Commands

All from the repo root (Node ≥ 24, pnpm; scripts are plain Node running `.ts` natively, so they work on Windows/macOS/Linux):

```bash
pnpm install
pnpm dev:setup      # first time: creates missing .dev.vars/.env from the examples, generates ADMIN_AUTH_SECRET, migrates and seeds
pnpm dev            # applies pending local migrations, then API :8787 + site :4321 + panel :5173 with prefixed logs
pnpm api:dev | web:dev | admin:dev      # one app; web and admin need the API running
pnpm build          # every app; the site build needs the API running (it reads it at build time)
pnpm web:build | admin:build | api:build
pnpm typecheck      # tsc for scripts/ + every package (api: cf types, tsc, test tsconfig, client .d.ts; admin: svelte-check; web: astro check)
pnpm test           # every package's tests (see Tests below)
pnpm api:test | web:test | admin:test
pnpm db:generate    # SQL migration from packages/shared/src/db/schema.ts (drizzle-kit) into packages/shared/migrations/
pnpm db:migrate | db:seed | db:reset [--yes]
pnpm db:import clients/<cliente>.json [--yes]   # client settings + sections; idempotent, never touches posts
pnpm db:create-admin --email <correo> --name "<nombre>"
```

Single test: `pnpm --filter <paquete> exec vitest run <archivo> -t "<nombre>"`, e.g. `pnpm --filter @repo/api exec vitest run test/media.test.ts -t "rechaza un SVG"`; in admin add `--project server` or `--project client`.

### Tests

All vitest 5, with `expect.requireAssertions`. Test names and comments in Spanish, describing behavior.

| Package | Where | What |
|---|---|---|
| `apps/api` | `test/*.test.ts` | Workers runtime via `@cloudflare/vitest-plugin`: D1 with the real migrations, R2 emptied between tests, Google and the Cloudflare API mocked by intercepting `fetch`. One test per phase-2 acceptance criterion. |
| `packages/shared` | `test/*.test.ts` | `renderMarkdown` (escaping, `media:`/`youtube:`), `readSiteSettings` and its validation, brand colors and contrast (`colors.ts`). |
| `apps/admin` | `src/**/*.test.ts` (project `server`, Node) | Pure helpers (`posts.ts`) and source guards such as `modal-usage.test.ts`. |
| `apps/admin` | `src/**/*.svelte.test.ts` (project `client`) | Components in **real Chromium** (`@vitest/browser-playwright` + `vitest-browser-svelte`, extends `vite.config.ts`). Parent-side fixtures live in `src/lib/components/testing/`. |
| `apps/web` | `test/*.test.ts` | `seo.ts` (share image, `og:locale`, JSON-LD escaping), and `build.test.ts`, which runs a real `astro build` against a fake HTTP API (`node:http`) into a temp dir and checks the phase-4 criteria: pages, 404s, no JavaScript (JSON-LD only), hreflang reciprocity, share metadata, one-locale output, failure without API. |

- Playwright is pinned to **1.65.1** because its Chromium (build 1255) is already installed on this machine; bumping it needs `pnpm --filter @repo/admin exec playwright install chromium`, which downloads a browser.
- In browser tests, `toHaveTextContent` on a `<dialog>` locator doesn't match; assert `modal.getByText('…')` is visible instead.
- **Re-run only the tests a change can affect, and only when it can affect them.** Changing code covered by tests (or adding behavior that needs a new test) means running that package's tests before finishing: `api:test` for `apps/api`, `web:test` for `apps/web` (including `build.test.ts` when pages, routes or `site.ts` change), `admin:test` for `apps/admin`, and `pnpm test` for `packages/shared`, which every app uses. Narrow it with a single file or `-t` when the change is local. Don't run tests for changes that can't affect them: docs, README/CLAUDE.md, comments, plain styling. Text-only edits to the messages files need `pnpm typecheck` (a missing key fails it) but no tests. Run `pnpm typecheck` after any code change; skip it for docs and comments.
- Every bug fix gets a regression test, and a new test must be shown to fail against the broken code (break it on purpose, run it, restore it). A test that can't fail is worse than none.
- New UI logic goes in plain `.ts` modules when possible so it's testable in Node; components get a `*.svelte.test.ts` when their behavior (open/close, focus, state sync with the parent) is what matters.
- Failure screenshots go to `.vitest/` (gitignored).

Everything that touches production starts with `prod:` (`prod:db:migrate`, `prod:db:seed`, `prod:db:import`, `prod:db:create-admin`, `prod:api:deploy`, `prod:deploy`); local commands never do. They read `.env.deploy` (+ `.env.secrets` for the API), show the target and require typing `prod` (`--yes` in CI). There is deliberately no `prod:web:deploy`, `prod:admin:deploy` or `prod:db:reset`: Pages builds the panel on each commit and the site when an ADMIN presses **Publicar sitio** (deploy hook). Don't name scripts after pnpm built-ins (`setup`, `init`, `deploy`).

## Architecture

- **`apps/api`** — Hono on a Cloudflare Worker. Configured by `cloudflare.config.ts` and driven by the **`cf` CLI — never Wrangler or `wrangler.toml`**. Local dev/bundling uses `@cloudflare/vite-plugin` (`vite.config.ts`); local D1/R2 state lives in `apps/api/.cloudflare/`. Only the `deploy` mode reads `.env.deploy`; any other mode uses simulated local resources. Routes are split into `/public/*` (read-only, used by the site at build time), `/admin/*` (session + `requireAdminOrigin` on mutations + `requireAdmin(roles?)`) and `/auth/admin/*` (Better Auth). `src/index.ts` chains the routes and exports `AppType`.
- **Auth**: Better Auth with the Drizzle adapter, **Google only**, `disableSignUp` — only emails an ADMIN authorized beforehand get in (`admin_users`), linked on first sign-in. Cookie prefix `cms-admin`, `SameSite=Lax`, so panel and API must be subdomains of one domain. Roles: `ADMIN` (everything) and `EDITOR` (posts, media). Inactive users are rejected on every request; at least one active ADMIN must remain.
- **`packages/shared`** (`@repo/shared`, separate entry points `/db`, `/schemas`, `/markdown`, `/locales`, `/icons`, `/colors`, `/brand-mark` so the panel never pulls DB code): Drizzle schema + migrations, Zod schemas shared by API, panel and scripts, `renderMarkdown()` (markdown-it, `html: false`; `![alt](media:<key>)` images, `[text](media:<key>)` documents, `![title](youtube:<id>)` → youtube-nocookie iframe), `LOCALES`, `SECTION_ICONS`.
- **Site settings** are one JSON row read through `readSiteSettings()`, which merges defaults, so adding a setting needs no migration. Localized texts are `Partial<Record<Locale, string>>` and fall back to the default locale. Exception: **«Acerca de»** (`about`, Markdown per locale) has its own panel page and is saved only through `PUT /admin/settings/about` (the full settings `PUT` keeps the stored value); the site builds `/<aboutSlug>` (from `LOCALES`, reserved for sections) only in locales that have their own text.
- **Posts** have per-locale translations, each published separately (`DRAFT`/`PUBLISHED`). Slug and section lock after the first publication. Publishing a post does **not** rebuild the site: it marks the site as changed; `POST /admin/site/publish` calls the Pages deploy hook (60 s cooldown, 409 over `PAGES_BUILD_LIMIT` unless `force`). `pages-builds.ts` counts builds of **all** Pages projects in the account incrementally; if the Cloudflare API fails it reports `available: false` and publishing still works.
- **Media**: uploads stream to R2 after the file signature is checked against the extension **before** writing; SVG and Office macros are rejected. In production files are served by R2's custom `media.` domain; `GET /media/:key` exists only when `ENVIRONMENT=development`.
- **`apps/admin`** — SvelteKit 3 SPA (`adapter-static`, `fallback: 'index.html'`, `ssr = false`, Svelte 5 runes). Talks to the API through `hc<AppType>` with `credentials: 'include'` (`src/lib/api.ts`); UI texts in `src/lib/messages/{es,en}.ts`.
- **`apps/web`** — Astro 7, `output: 'static'`, no adapter. `src/lib/site.ts` loads settings, sections and all published posts for every active locale **once per build**; if the API fails the build fails (never publish an empty site). Locales come from the API, so Astro's `i18n` option is not used: routes are `src/pages/[...locale]/…` with the default locale unprefixed (`/noticias/mi-post`, `/en/news/my-post`). Untranslated posts get no page in that locale; the language switcher falls back to the section. `hreflang` only points to published translations (+ `x-default` to the default locale); `sitemap.xml.ts` emits the same alternates. No JavaScript is shipped; the only `<script>` is `application/ld+json` (built in `src/lib/seo.ts`, escaped). Share metadata (Open Graph, Twitter, `article:*`) is complete on every page; the share image is the post cover, else the settings' `ogImage`, and only PNG/JPG count — otherwise no image is declared (no images are generated at build time, by decision). Without an uploaded favicon the site serves `/favicon.svg`, the panel's brand mark (`@repo/shared/brand-mark`). Editorial look: warm paper background, rules instead of cards, Newsreader (self-hosted through Astro's Fonts API with the `local` provider, files from `@fontsource-variable/newsreader`; nothing is fetched from third parties) for headlines and text, system sans for navigation and metadata. Brand colors are accents, never page backgrounds; they become CSS variables with text colors computed against the paper (≥ 4.5:1, `@repo/shared/colors`, also used by the panel's header preview) — `PAPER` there must match `--paper` in `global.css`. UI texts in `src/messages/{es,en}.ts`.
- **Adding a locale** = an entry in `LOCALES` + a messages file in web and in admin (the `satisfies Record<Locale, Messages>` makes a missing key fail `typecheck`). No migrations, no logic changes; a locale can only be enabled once every section has it.

## Rules (from the project plan)

- The product is generic: client names, texts, colors, sections and domains never go in code, seeds, tests, resource names or the README — use "Mi sitio" and `example.com`. Client files live in `clients/` (gitignored).
- `web` and `admin` run no server code: no Pages Functions, `_worker.js`, `@astrojs/cloudflare`, `prerender = false`, `+page.server.ts`, `server:defer`, Astro Actions or sessions.
- `web` and `admin` import `AppType` with `import type` only, never API runtime code.
- No visible text hardcoded in components; it goes in the messages files.
- No features, dependencies, tables, routes or commented-out code "for later". Check current docs before installing or configuring anything; if they contradict the plan, stop and explain before changing the architecture.
- Strict TS with `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`; no `any`, no `@ts-ignore`. Relative imports carry the `.ts` extension.
- Versions are pinned. `hono`, `zod`, `drizzle-orm` and `typescript` come from the pnpm `catalog:`; brand-new releases must be listed in `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`. TypeScript stays on 6.x (`@astrojs/check` doesn't support 7).

## Gotchas

- **The panel and site type the API through a precompiled `.d.ts`** (`apps/api/tsconfig.client.json` → `apps/api/dist/types/…`, exported as `@repo/api/client`) so Workers types don't leak into svelte-check/astro check. After changing API routes run `pnpm --filter @repo/api run client:types`; the `typecheck` and admin `dev` scripts already do it. A stale `.d.ts` shows up as type errors in admin/web that aren't real.
- Hono validators infer defaulted query fields as required; `lib/validate.ts` casts input/output types manually with `z.input`/`z.output`.
- **SvelteKit 3**: `$env/*` and `$lib` no longer exist. Env vars are declared in `apps/admin/src/env.ts` (`defineEnvVars`) and read from `$app/env/public`; `#lib/*` is a Node `imports` alias used **with extension** (`#lib/api.ts`). `class:` directives and `{@const}` are deprecated (use `class={{ x: cond }}`); `goto(…, { replace: true })`, not `replaceState`.
- The API's Vite server has `cors: false` (otherwise Vite answers preflights itself, without credentials, and panel uploads/mutations break) and `publicDir: false`.
- `GET /public/settings` has CORS **without** credentials; the panel fetches it with per-call `credentials: 'omit'`.
- `cf d1 migrations apply` targets the remote DB unless `--local` is passed; `db:migrate` passes it explicitly — keep it that way in any new local command.
- Astro uses `build.format: 'file'` + `trailingSlash: 'never'` so the output has exactly `404.html` and `en/404.html` (Pages serves the nearest one) and `noticias/mi-post.html`. Astro 7's `compressHTML: 'jsx'` drops whitespace between inline elements: add `{' '}` where needed.
- Site env vars (`API_URL`, `SITE_URL`, `MEDIA_URL`) go through `astro:env` (`envField`, `context: 'server'`); they are only read at build time.
- Icons: `@lucide/svelte` (panel, per-icon imports) and `lucide-static` (site, each SVG inlined via `lucide-static/icons/<name>.svg?raw`, because its named exports lack aliases like `music`, `bike`, `building-2`). Both maps (`apps/admin/src/lib/section-icons.ts`, `apps/web/src/lib/section-icons.ts`) are typed `Record<SectionIcon, …>`, so changing `SECTION_ICONS` breaks the build until they're updated.
- In local dev **Publicar sitio** always answers "falta el deploy hook" (`CLOUDFLARE_DEPLOY_HOOK_URL` is empty) and the "cambios sin publicar" badge never clears; that's expected. `pnpm dev` serves the site in dev mode, which re-reads the API on every reload.
- **`Dialog` and `Sheet` must always be used with `bind:open`.** They close themselves (Escape, ✕, backdrop click); with a one-way `open={x}` the parent never learns it closed, keeps `x = true`, and the next "open" changes nothing, so the modal never shows again. `modal-usage.test.ts` fails the build if any usage lacks `bind:open`.
- Panel sign-in needs `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` in `apps/api/.dev.vars` and the local redirect URI `http://localhost:8787/auth/admin/callback/google`. For browser testing, ask the user to sign in or for a test account rather than touching their data; test data created for a check should be removed afterwards (`pnpm db:reset`).

## Branches & commits

- `main` is the production branch (both Pages projects build from it). Work goes by phases/sections; one commit per section of work.
- After every change, end your reply with a proposed commit message ready to paste: Conventional Commits in Spanish (`feat: …`, `fix: …`, `docs: …`; add a scope such as `feat(panel): …` when it helps), short subject plus a bullet body when the change spans several files. Do not commit unless asked.
