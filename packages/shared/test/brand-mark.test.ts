import { describe, expect, it } from 'vitest';
import { brandMarkForeground, brandMarkSvg, brandMarkUrl } from '../src/brand-mark.ts';

describe('brandMarkForeground', () => {
  it('usa trazo blanco sobre colores oscuros y tinta sobre colores claros', () => {
    expect(brandMarkForeground('#2563EB')).toBe('#ffffff');
    expect(brandMarkForeground('#111111')).toBe('#ffffff');
    expect(brandMarkForeground('#FACC15')).toBe('#1d1b18');
    expect(brandMarkForeground('#F5F5F5')).toBe('#1d1b18');
  });
});

describe('brandMarkSvg', () => {
  it('pinta el fondo con el color principal del sitio', () => {
    const svg = brandMarkSvg('#0F766E');
    expect(svg).toContain('fill="#0F766E"');
    expect(svg).toContain('stroke="#ffffff"');
  });

  it('se puede usar como data URL', () => {
    const url = brandMarkUrl('#0F766E');
    expect(url.startsWith('data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(url.slice('data:image/svg+xml,'.length))).toBe(brandMarkSvg('#0F766E'));
  });
});
