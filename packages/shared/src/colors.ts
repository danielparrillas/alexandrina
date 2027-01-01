/** Contraste WCAG: el sitio exige al menos 4.5:1 para el texto. */
export const MIN_CONTRAST = 4.5;

/** Fondo de las páginas del sitio (`--paper` en apps/web/src/styles/global.css): los colores de texto se calculan contra él. */
export const PAPER = '#FBF9F4';

const DARK_TEXT = '#111827';
const LIGHT_TEXT = '#FFFFFF';

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Color del texto sobre un fondo: blanco u oscuro, el que contraste más. Con fondos
 * intermedios (un gris medio) ninguno llega a 4.5:1; entonces se usa negro puro, y
 * entre blanco y negro puro siempre hay uno que llega.
 */
export function textOn(background: string): string {
  const best = contrast(background, LIGHT_TEXT) >= contrast(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;
  if (contrast(background, best) >= MIN_CONTRAST) return best;
  return contrast(background, LIGHT_TEXT) >= contrast(background, '#000000') ? LIGHT_TEXT : '#000000';
}

/**
 * El color de marca usado como texto sobre `background` (enlaces sobre el papel).
 * Si no llega a 4.5:1, se oscurece o aclara hasta llegar.
 */
export function readableColor(color: string, background: string): string {
  if (contrast(color, background) >= MIN_CONTRAST) return color;
  const target: Rgb = luminance(background) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  const base = parse(color);
  for (let step = 1; step <= 20; step++) {
    const mix = step / 20;
    const candidate = toHex(base.map((channel, i) => channel + ((target[i] ?? 0) - channel) * mix) as Rgb);
    if (contrast(candidate, background) >= MIN_CONTRAST) return candidate;
  }
  return textOn(background);
}

/** Variables CSS de la marca, con el texto calculado para cada fondo. */
export function themeVariables(primary: string, accent: string): string {
  const page = PAPER;
  return [
    `--primary: ${primary}`,
    `--on-primary: ${textOn(primary)}`,
    `--primary-text: ${readableColor(primary, page)}`,
    `--accent: ${accent}`,
    `--on-accent: ${textOn(accent)}`,
    `--accent-text: ${readableColor(accent, page)}`,
  ].join('; ');
}
