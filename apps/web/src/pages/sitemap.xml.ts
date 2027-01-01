import type { APIRoute } from 'astro';
import { isLocale, type Locale } from '@repo/shared/locales';
import { aboutLocales, aboutPath, absoluteUrl, homePath, loadSite, postPath, sectionPath, type PageLink } from '../lib/site.ts';

type Entry = { path: string; lastmod?: string; alternates: PageLink[] };

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** sitemap.xml con las mismas alternativas `hreflang` que las páginas. */
export const GET = (async () => {
  const site = await loadSite();
  const active = (code: string): code is Locale => isLocale(code) && site.locales.includes(code);
  const entries: Entry[] = [];

  const homes = site.locales.map((locale) => ({ locale, path: homePath(site, locale) }));
  for (const home of homes) entries.push({ path: home.path, alternates: homes });

  const abouts = aboutLocales(site).map((locale) => ({ locale, path: aboutPath(site, locale) }));
  for (const about of abouts) entries.push({ path: about.path, alternates: abouts });

  for (const locale of site.locales) {
    for (const section of site.sections[locale] ?? []) {
      const path = sectionPath(site, locale, section.slug);
      const alternates: PageLink[] = [
        { locale, path },
        ...Object.entries(section.alternates).flatMap(([code, slug]) =>
          active(code) ? [{ locale: code, path: sectionPath(site, code, slug) }] : [],
        ),
      ];
      entries.push({ path, alternates });
    }
    for (const post of site.posts[locale] ?? []) {
      const path = postPath(site, locale, post.section.slug, post.slug);
      const alternates: PageLink[] = [
        { locale, path },
        ...post.alternates.flatMap((alternate) =>
          active(alternate.locale)
            ? [{ locale: alternate.locale, path: postPath(site, alternate.locale, alternate.sectionSlug, alternate.slug) }]
            : [],
        ),
      ];
      entries.push({ path, lastmod: post.updatedAt, alternates });
    }
  }

  const multilingual = site.locales.length > 1;
  const urls = entries.map((entry) => {
    const links = multilingual
      ? [
          ...entry.alternates.map(
            (link) => `    <xhtml:link rel="alternate" hreflang="${link.locale}" href="${escapeXml(absoluteUrl(link.path))}"/>`,
          ),
          ...entry.alternates
            .filter((link) => link.locale === site.defaultLocale)
            .map((link) => `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(absoluteUrl(link.path))}"/>`),
        ]
      : [];
    return [
      '  <url>',
      `    <loc>${escapeXml(absoluteUrl(entry.path))}</loc>`,
      ...(entry.lastmod ? [`    <lastmod>${entry.lastmod}</lastmod>`] : []),
      ...links,
      '  </url>',
    ].join('\n');
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}) satisfies APIRoute;
