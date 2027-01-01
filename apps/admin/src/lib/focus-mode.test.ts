import { describe, expect, it } from 'vitest';
import { isFocusRoute } from './focus-mode.ts';

describe('isFocusRoute', () => {
  it('abre a pantalla completa el editor de posts y el de «Acerca de»', () => {
    expect(isFocusRoute('/posts/new')).toBe(true);
    expect(isFocusRoute('/posts/[id]')).toBe(true);
    expect(isFocusRoute('/about')).toBe(true);
  });

  it('deja el resto de páginas con la barra lateral', () => {
    expect(isFocusRoute('/posts')).toBe(false);
    expect(isFocusRoute('/dashboard')).toBe(false);
    expect(isFocusRoute('/sections/[id]')).toBe(false);
    expect(isFocusRoute(null)).toBe(false);
  });
});
