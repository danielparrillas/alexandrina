/**
 * Metadatos para compartir (Open Graph, Twitter) y datos estructurados (JSON-LD).
 * Funciones puras: no leen la API ni `astro:env`, así que se prueban en Node.
 */

/** Tipos de imagen que todas las redes muestran en la vista previa de un enlace. */
const SHARE_IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

/**
 * Tipo de la imagen para compartir, o `undefined` si no sirve. WebP y AVIF se
 * descartan: varias redes no los muestran y el enlace quedaría con un hueco.
 */
export function shareImageType(key: string): string | undefined {
  const ext = key.toLowerCase().split('.').pop() ?? '';
  return SHARE_IMAGE_TYPES[ext];
}

/** La primera imagen que sirve para compartir; sin ninguna, la página no declara imagen. */
export function pickShareImage(...candidates: (ShareImage | undefined)[]): ShareImage | undefined {
  return candidates.find((image) => image !== undefined && shareImageType(image.key) !== undefined);
}

export type ShareImage = { key: string; alt: string };

/**
 * `og:locale` exige idioma y país (`es_SV`). Un formato sin país (`es`) se completa
 * con el más probable según los datos del propio `Intl` (`es_ES`).
 */
export function ogLocale(regionalFormat: string): string {
  const { language, region } = new Intl.Locale(regionalFormat).maximize();
  return region ? `${language}_${region}` : language;
}

export type JsonLd = Record<string, unknown>;

/**
 * Contenido del `<script type="application/ld+json">`. Se escapan `<`, `>` y `&`
 * para que un título con `</script>` no pueda cerrar la etiqueta.
 */
export function jsonLdHtml(graph: JsonLd[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

type Site = { name: string; url: string; logo?: string | undefined };

function organization(site: Site): JsonLd {
  return {
    '@type': 'Organization',
    name: site.name,
    url: site.url,
    ...(site.logo ? { logo: site.logo } : {}),
  };
}

export function websiteLd(site: Site & { description: string; inLanguage: string }): JsonLd {
  return {
    '@type': 'WebSite',
    name: site.name,
    url: site.url,
    description: site.description,
    inLanguage: site.inLanguage,
    publisher: organization(site),
  };
}

export type Crumb = { name: string; url: string };

export function breadcrumbLd(crumbs: Crumb[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: crumb.url })),
  };
}

export function pageLd(page: {
  type: 'CollectionPage' | 'AboutPage';
  name: string;
  description?: string | undefined;
  url: string;
  inLanguage: string;
  site: Site;
}): JsonLd {
  return {
    '@type': page.type,
    name: page.name,
    ...(page.description ? { description: page.description } : {}),
    url: page.url,
    inLanguage: page.inLanguage,
    isPartOf: { '@type': 'WebSite', name: page.site.name, url: page.site.url },
  };
}

export function postLd(post: {
  headline: string;
  description?: string | undefined;
  url: string;
  image?: string | undefined;
  datePublished?: string | undefined;
  dateModified: string;
  author?: string | undefined;
  section?: string | undefined;
  inLanguage: string;
  site: Site;
}): JsonLd {
  return {
    '@type': 'BlogPosting',
    headline: post.headline,
    ...(post.description ? { description: post.description } : {}),
    url: post.url,
    mainEntityOfPage: post.url,
    ...(post.image ? { image: post.image } : {}),
    ...(post.datePublished ? { datePublished: post.datePublished } : {}),
    dateModified: post.dateModified,
    // Sin autor, firma el sitio.
    author: post.author ? { '@type': 'Person', name: post.author } : organization(post.site),
    ...(post.section ? { articleSection: post.section } : {}),
    inLanguage: post.inLanguage,
    publisher: organization(post.site),
  };
}
