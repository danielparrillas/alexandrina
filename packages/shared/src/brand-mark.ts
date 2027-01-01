/**
 * Icono del panel y favicon del sitio cuando no hay logo o favicon propios: una hoja con
 * la esquina doblada sobre un cuadro del color principal del sitio. El trazo es
 * claro u oscuro según la luminancia del color, para que siempre se distinga.
 */

const INK = '#1d1b18';
const PAPER = '#ffffff';

/** Luminancia relativa (WCAG) de un color `#RRGGBB`. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Color del trazo sobre `primary`: el de más contraste entre blanco y tinta. */
export function brandMarkForeground(primary: string): string {
  const l = luminance(primary);
  return contrast(l, luminance(PAPER)) >= contrast(l, luminance(INK)) ? PAPER : INK;
}

export function brandMarkSvg(primary: string): string {
  const fg = brandMarkForeground(primary);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
    `<rect width="32" height="32" rx="8" fill="${primary}"/>`,
    '<rect width="32" height="32" rx="8" fill="url(#g)"/>',
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">',
    `<stop offset="0" stop-color="${fg}" stop-opacity=".16"/><stop offset="1" stop-color="${fg}" stop-opacity="0"/>`,
    '</linearGradient></defs>',
    `<g fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`,
    '<path d="M9 6.5h10l5 5v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-18a1 1 0 0 1 1-1z"/>',
    '<path d="M19 6.5v5h5"/>',
    '<path d="M12 16h8M12 20h5.5"/>',
    '</g></svg>',
  ].join('');
}

/** El icono como `data:` URL, para `<img src>` y `<link rel="icon">`. */
export function brandMarkUrl(primary: string): string {
  return `data:image/svg+xml,${encodeURIComponent(brandMarkSvg(primary))}`;
}
