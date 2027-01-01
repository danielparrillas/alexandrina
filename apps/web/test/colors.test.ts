import { describe, expect, it } from 'vitest';
import { contrast, MIN_CONTRAST, PAPER, readableColor, textOn, themeVariables } from '../src/lib/colors.ts';

const WHITE = '#FFFFFF';
const SAMPLES = ['#777777', '#7F7F7F', '#8A8A8A', '#6B7280', '#2563EB', '#FACC15', '#FFFFFF', '#000000', '#64748B', '#22C55E', '#F97316', '#0F766E', '#E11D48', '#A3E635', '#808080'];

describe('colores', () => {
  it('calcula el contraste WCAG', () => {
    expect(contrast('#000000', WHITE)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, WHITE)).toBeCloseTo(1, 5);
    expect(contrast('#767676', WHITE)).toBeGreaterThanOrEqual(4.5);
  });

  it('elige texto blanco u oscuro con al menos 4.5:1 sobre cualquier fondo', () => {
    for (const background of SAMPLES) {
      expect(contrast(textOn(background), background), background).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
    expect(textOn('#FACC15')).not.toBe(WHITE);
    expect(textOn('#1E3A8A')).toBe(WHITE);
  });

  it('ajusta el color de marca usado como texto hasta llegar a 4.5:1', () => {
    for (const color of SAMPLES) {
      expect(contrast(readableColor(color, WHITE), WHITE), color).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
    // Un color que ya cumple no se toca.
    expect(readableColor('#1E3A8A', WHITE)).toBe('#1E3A8A');
  });

  it('expone las variables CSS de la marca', () => {
    const vars = themeVariables('#FACC15', '#0F766E');
    expect(vars).toContain('--primary: #FACC15');
    expect(vars).toMatch(/--on-primary: #111827/);
    expect(vars).toMatch(/--primary-text: #[0-9A-F]{6}/);
  });

  it('calcula los colores de texto de la marca contra el papel de la página, no contra blanco', () => {
    // #767676 llega a 4.5:1 sobre blanco pero no sobre el papel, que es algo más oscuro.
    for (const color of [...SAMPLES, '#767676']) {
      const vars = themeVariables(color, color);
      for (const name of ['--primary-text', '--accent-text']) {
        const value = vars.match(new RegExp(`${name}: (#[0-9A-F]{6})`))?.[1] ?? '';
        expect(contrast(value, PAPER), `${name} ${color}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    }
  });
});

describe('contraste en toda la gama', () => {
  it('ningún fondo gris queda por debajo de 4.5:1', () => {
    for (let value = 0; value <= 255; value++) {
      const hex = `#${value.toString(16).padStart(2, '0').repeat(3)}`.toUpperCase();
      expect(contrast(textOn(hex), hex), hex).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
