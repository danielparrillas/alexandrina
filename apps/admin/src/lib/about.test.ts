import { describe, expect, it } from 'vitest';
import { aboutChanged, cleanAbout } from './about.ts';

describe('cleanAbout', () => {
  it('quita los idiomas sin texto o solo con espacios', () => {
    expect(cleanAbout({ es: 'Quiénes somos', en: '  \n' })).toEqual({ es: 'Quiénes somos' });
    expect(cleanAbout({ es: '' })).toEqual({});
  });
});

describe('aboutChanged', () => {
  it('detecta un texto nuevo, cambiado o borrado', () => {
    expect(aboutChanged({ es: 'A', en: 'B' }, { es: 'A' })).toBe(true);
    expect(aboutChanged({ es: 'A2' }, { es: 'A' })).toBe(true);
    expect(aboutChanged({ es: '' }, { es: 'A' })).toBe(true);
  });

  it('abrir una pestaña y dejarla en blanco no es un cambio', () => {
    expect(aboutChanged({ es: 'A', en: '' }, { es: 'A' })).toBe(false);
    expect(aboutChanged({}, {})).toBe(false);
  });
});
