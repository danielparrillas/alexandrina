import { defineConfig, envField, fontProviders } from 'astro/config';

// Rangos Unicode de los archivos de Newsreader (los mismos que trae su CSS): el
// navegador baja `latin-ext` solo si la página usa alguno de esos caracteres.
const LATIN =
  'U+20-7E, U+A0-FF, U+131, U+152-153, U+1FA-1FB, U+22A-22D, U+2BC, U+2C6, U+2DA, U+2DC, U+300-304, U+308-30A, U+323, U+1EA0-1EA1, U+1EA4-1EAD, U+1EB8-1EB9, U+1EBE-1EC7, U+1ECC-1ECD, U+1ED0-1ED9, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215';
const LATIN_EXT =
  'U+100-130, U+134-148, U+14A-151, U+154-17E, U+18F, U+192, U+1A0-1A1, U+1AF-1B0, U+1C4-1CC, U+1E6-1E7, U+1EA-1EB, U+1FA-21B, U+22A-22D, U+230-233, U+237, U+259, U+2B9-2BA, U+2BC, U+2C7, U+2DD, U+300-301, U+303-304, U+306-309, U+30B-30C, U+30F, U+311, U+31B, U+323, U+326-328, U+1E80-1E85, U+1E9E, U+1EF2-1EF9, U+2020, U+20A1, U+20A3-20A4, U+20A6-20A7, U+20A9, U+20AB, U+20AD, U+20B1-20B2, U+20B5, U+20B9-20BA, U+20BC-20BD';

/** @param {'latin' | 'latin-ext'} subset @param {'normal' | 'italic'} style */
const newsreader = (subset, style) => ({
  // Archivo con los ejes de peso y de tamaño óptico (opsz).
  src: [`@fontsource-variable/newsreader/files/newsreader-${subset}-opsz-${style}.woff2`],
  weight: '200 800',
  style,
  unicodeRange: /** @type {[string, ...string[]]} */ ((subset === 'latin' ? LATIN : LATIN_EXT).split(', ')),
});

// Sitio 100 % estático, sin adaptador. Los idiomas activos vienen de la API al
// compilar, así que no se usa la opción `i18n` de Astro.
export default defineConfig({
  output: 'static',
  // `file` genera `404.html` y `en/404.html` (Pages usa el 404.html más cercano)
  // y `/noticias/mi-post.html`, que Pages sirve como `/noticias/mi-post`.
  build: { format: 'file' },
  trailingSlash: 'never',
  server: { port: 4321 },
  // Tipografía de titulares y textos, servida desde el propio sitio (sin pedir nada
  // a terceros al compilar ni al visitar).
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Newsreader',
      cssVariable: '--font-serif',
      fallbacks: ['Georgia', 'serif'],
      options: {
        variants: [
          newsreader('latin', 'normal'),
          newsreader('latin-ext', 'normal'),
          newsreader('latin', 'italic'),
          newsreader('latin-ext', 'italic'),
        ],
      },
    },
  ],
  env: {
    schema: {
      // Solo se leen al compilar; ninguna llega al navegador.
      API_URL: envField.string({ context: 'server', access: 'public', url: true }),
      SITE_URL: envField.string({ context: 'server', access: 'public', url: true }),
      MEDIA_URL: envField.string({ context: 'server', access: 'public', url: true }),
    },
  },
});
