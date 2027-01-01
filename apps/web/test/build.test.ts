// Compila el sitio de verdad (astro build) contra una API simulada y revisa la salida:
// los criterios de la fase 4 sin necesitar la API real ni una base de datos.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { readSiteSettings } from '@repo/shared/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PublicPost, PublicSection } from '../src/lib/api.ts';

const WEB_DIR = join(import.meta.dirname, '..');
const SITE_URL = 'https://www.example.com';
const MEDIA_URL = 'https://media.example.com';
const COVER = '0f8fad5b-d9cb-469f-a165-70867728950e.png';
const PDF = '7c9e6679-7425-40de-944b-e07fc1f90ae7.pdf';

type Fixture = {
  locales: string[];
  sections: Record<string, PublicSection[]>;
  posts: Record<string, PublicPost[]>;
  about?: Record<string, string>;
};

function post(overrides: Partial<PublicPost> & Pick<PublicPost, 'id' | 'slug' | 'title' | 'section'>): PublicPost {
  return {
    excerpt: `${overrides.title}: resumen.`,
    content: `Texto.\n\n![Gráfico](media:${COVER})\n\n[Informe (PDF, 2 KB)](media:${PDF})\n\n![Video](youtube:dQw4w9WgXcQ)\n\n<script>alert(1)</script>`,
    coverImage: COVER,
    coverAlt: 'Portada',
    publishedAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    author: 'Autora de prueba',
    alternates: [],
    ...overrides,
  };
}

const news = (locale: 'es' | 'en'): PublicSection => ({
  key: 'noticias',
  icon: 'newspaper',
  sortOrder: 1,
  slug: locale === 'es' ? 'noticias' : 'news',
  name: locale === 'es' ? 'Noticias' : 'News',
  description: locale === 'es' ? 'Novedades.' : 'Updates.',
  alternates: locale === 'es' ? { en: 'news' } : { es: 'noticias' },
});

/**
 * Dos idiomas: un post traducido y otro publicado solo en español (su inglés es borrador).
 * «Acerca de» solo tiene texto en español.
 */
const BILINGUAL: Fixture = {
  locales: ['es', 'en'],
  about: { es: `## Quiénes somos\n\n![Equipo](media:${COVER})` },
  sections: { es: [news('es')], en: [news('en')] },
  posts: {
    es: [
      post({ id: 'p1', slug: 'informe', title: 'Informe', section: { key: 'noticias', slug: 'noticias' }, alternates: [{ locale: 'en', sectionSlug: 'news', slug: 'report' }] }),
      post({ id: 'p2', slug: 'solo-espanol', title: 'Solo en español', section: { key: 'noticias', slug: 'noticias' }, author: null }),
    ],
    en: [post({ id: 'p1', slug: 'report', title: 'Report', section: { key: 'noticias', slug: 'news' }, alternates: [{ locale: 'es', sectionSlug: 'noticias', slug: 'informe' }] })],
  },
};

const MONOLINGUAL: Fixture = {
  locales: ['es'],
  sections: { es: [{ ...news('es'), alternates: {} }] },
  posts: { es: [post({ id: 'p1', slug: 'informe', title: 'Informe', section: { key: 'noticias', slug: 'noticias' } })] },
};

/** API falsa con las tres rutas públicas que lee el sitio. */
function fakeApi(fixture: Fixture): Promise<Server> {
  const settings = readSiteSettings({
    enabledLocales: fixture.locales,
    defaultLocale: 'es',
    tagline: { es: 'Un lema' },
    about: fixture.about,
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const locale = url.searchParams.get('locale') ?? '';
    const send = (body: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === '/public/settings') return send(settings);
    if (url.pathname === '/public/sections') return send({ locale, items: fixture.sections[locale] ?? [] });
    if (url.pathname === '/public/posts') {
      const items = url.searchParams.get('page') === '1' ? (fixture.posts[locale] ?? []) : [];
      return send({ locale, page: 1, pageSize: 100, total: fixture.posts[locale]?.length ?? 0, items });
    }
    res.writeHead(404).end();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function build(apiUrl: string, outDir: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn('pnpm', ['exec', 'astro', 'build', '--outDir', outDir], {
      cwd: WEB_DIR,
      env: { ...process.env, API_URL: apiUrl, SITE_URL, MEDIA_URL },
      shell: true,
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => resolve({ code, output }));
  });
}

function files(root: string, dir = root): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(root, path) : [relative(root, path).replaceAll('\\', '/')];
  });
}

/** Archivo que sirve una dirección del sitio (build.format: 'file'). */
const fileFor = (url: string) => {
  const path = url.replace(SITE_URL, '') || '/';
  return path === '/' ? 'index.html' : `${path.slice(1)}.html`;
};

const tempDirs: string[] = [];
const servers: Server[] = [];

async function buildSite(fixture: Fixture) {
  const server = await fakeApi(fixture);
  servers.push(server);
  const outDir = mkdtempSync(join(tmpdir(), 'sitio-'));
  tempDirs.push(outDir);
  const { code, output } = await build(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, outDir);
  expect(code, output).toBe(0);
  const read = (file: string) => readFileSync(join(outDir, file), 'utf8');
  return { outDir, all: files(outDir), read };
}

afterAll(() => {
  for (const server of servers) server.close();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('compilación con dos idiomas', () => {
  let site: Awaited<ReturnType<typeof buildSite>>;
  beforeAll(async () => {
    site = await buildSite(BILINGUAL);
  }, 180_000);

  it('genera inicio, secciones, posts, una 404 por idioma y el sitemap, sin código de servidor', () => {
    expect(site.all.filter((file) => !file.startsWith('_astro/')).sort()).toEqual(
      ['404.html', 'acerca-de.html', 'en.html', 'en/404.html', 'en/news.html', 'en/news/report.html', 'index.html', 'noticias.html', 'noticias/informe.html', 'noticias/solo-espanol.html', 'sitemap.xml'].sort(),
    );
    expect(existsSync(join(site.outDir, '_worker.js'))).toBe(false);
    expect(existsSync(join(site.outDir, 'functions'))).toBe(false);
  });

  it('no lleva scripts, formularios ni llamadas a la API, y los archivos salen de MEDIA_URL', () => {
    for (const file of site.all.filter((name) => name.endsWith('.html'))) {
      const html = site.read(file);
      expect(html, file).not.toMatch(/<script|<form|\/public\/|127\.0\.0\.1/i);
      for (const [, src] of html.matchAll(/<img[^>]*src="([^"]+)"/g)) expect(src, file).toMatch(new RegExp(`^${MEDIA_URL}/`));
    }
    const post = site.read('noticias/informe.html');
    expect(post).toContain('&lt;script&gt;');
    expect(post).toContain(`href="${MEDIA_URL}/${PDF}"`);
    expect(post).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('«Acerca de» solo tiene página en los idiomas con texto, y el pie la enlaza solo en ellos', () => {
    const about = site.read('acerca-de.html');
    expect(about).toContain('<h2>Quiénes somos</h2>');
    expect(about).toContain(`src="${MEDIA_URL}/${COVER}"`);
    expect(about).toContain('<a href="/en" lang="en" hreflang="en">');
    expect(site.read('index.html')).toContain('<a href="/acerca-de">Acerca de</a>');
    expect(site.read('en.html')).not.toMatch(/href="\/en\/about"/);
    expect(site.read('sitemap.xml')).toContain(`<loc>${SITE_URL}/acerca-de</loc>`);
  });

  it('muestra el autor solo en los posts que lo tienen', () => {
    expect(site.read('noticias/informe.html')).toContain('Por Autora de prueba');
    expect(site.read('noticias/solo-espanol.html')).not.toContain('Por ');
  });

  it('un post solo en español no tiene página en inglés y su selector lleva a la sección', () => {
    const html = site.read('noticias/solo-espanol.html');
    expect(html).toContain('<a href="/en/news" lang="en" hreflang="en">');
    expect(html).not.toMatch(/hreflang="en" href=/);
  });

  it('los hreflang son recíprocos y apuntan a páginas existentes', () => {
    const alternates = new Map<string, { lang: string; url: string }[]>();
    for (const file of site.all.filter((name) => name.endsWith('.html'))) {
      const html = site.read(file);
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      const links = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => ({ lang: m[1] ?? '', url: m[2] ?? '' }));
      for (const link of links) expect(existsSync(join(site.outDir, fileFor(link.url))), `${file} → ${link.url}`).toBe(true);
      if (canonical) alternates.set(canonical, links);
    }
    for (const [page, links] of alternates) {
      for (const link of links.filter((l) => l.lang !== 'x-default')) {
        expect(alternates.get(link.url)?.some((back) => back.url === page), `${page} ↔ ${link.url}`).toBe(true);
      }
    }
    expect(site.read('noticias/informe.html')).toContain(`hreflang="x-default" href="${SITE_URL}/noticias/informe"`);
  });

  it('cada página declara su idioma y el sitemap incluye las alternativas', () => {
    expect(site.read('index.html')).toContain('<html lang="es">');
    expect(site.read('en/news/report.html')).toContain('<html lang="en">');
    const sitemap = site.read('sitemap.xml');
    expect(sitemap).toContain(`<loc>${SITE_URL}/noticias/solo-espanol</loc>`);
    expect(sitemap).toContain(`hreflang="en" href="${SITE_URL}/en/news/report"`);
  });
});

describe('compilación con un solo idioma', () => {
  it('no hay selector, prefijos ni hreflang', async () => {
    const site = await buildSite(MONOLINGUAL);
    expect(site.all.some((file) => file.startsWith('en'))).toBe(false);
    for (const file of site.all.filter((name) => name.endsWith('.html'))) {
      const html = site.read(file);
      expect(html, file).not.toContain('hreflang');
      expect(html, file).not.toMatch(/class="languages[ "]/);
    }
    expect(site.read('sitemap.xml')).not.toContain('xhtml:link');
  }, 180_000);
});

describe('compilación sin API', () => {
  it('falla con un mensaje claro', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'sitio-'));
    tempDirs.push(outDir);
    const { code, output } = await build('http://127.0.0.1:9', outDir);
    expect(code).not.toBe(0);
    expect(output).toContain('No se pudo conectar con la API');
  }, 180_000);
});
