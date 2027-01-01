import { describe, expect, it } from 'vitest';
import { sectionSlugSchema } from '../src/schemas/sections.ts';

describe('sectionSlugSchema', () => {
  it('no admite los códigos de idioma ni las rutas propias del sitio', () => {
    for (const slug of ['es', 'en', '404', 'sitemap']) expect(sectionSlugSchema.safeParse(slug).success, slug).toBe(false);
  });

  it('no admite la dirección de la página «Acerca de» de ningún idioma', () => {
    expect(sectionSlugSchema.safeParse('acerca-de').success).toBe(false);
    expect(sectionSlugSchema.safeParse('about').success).toBe(false);
    expect(sectionSlugSchema.safeParse('noticias').success).toBe(true);
  });
});
