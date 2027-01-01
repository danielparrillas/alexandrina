import { contrast, MIN_CONTRAST, PAPER } from '@repo/shared/colors';
import { describe, expect, it } from 'vitest';
import { adjustedTextColor, previewSections } from './site-preview.ts';

describe('previewSections', () => {
  const sections = [
    { translations: { es: { name: 'Noticias' }, en: { name: 'News' } } },
    { translations: { es: { name: 'Agenda' } } },
    { translations: {} },
  ];

  it('usa el nombre del idioma mostrado y, si falta, el del idioma principal', () => {
    expect(previewSections(sections, 'en', 'es')).toEqual(['News', 'Agenda']);
    expect(previewSections(sections, 'es', 'es')).toEqual(['Noticias', 'Agenda']);
  });
});

describe('adjustedTextColor', () => {
  it('no avisa si el color ya se lee sobre el papel, aunque no contraste con blanco', () => {
    // Un verde oscuro: se lee bien como texto sobre el papel.
    expect(adjustedTextColor('#173F36')).toBeNull();
  });

  it('avisa con el tono que usará el sitio cuando el color no llega a 4.5:1 sobre el papel', () => {
    const note = adjustedTextColor('#22C55E');
    expect(note?.ratio).toBe(contrast('#22C55E', PAPER).toFixed(1));
    expect(contrast(note?.color ?? '#FFFFFF', PAPER)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it('compara contra el papel del sitio y no contra blanco', () => {
    // #767676 llega a 4.5:1 sobre blanco, pero no sobre el papel.
    expect(adjustedTextColor('#767676')).not.toBeNull();
  });

  it('no dice nada mientras el color se está escribiendo', () => {
    expect(adjustedTextColor('#22C5')).toBeNull();
  });
});
