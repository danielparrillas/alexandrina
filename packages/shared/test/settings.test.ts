import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readSiteSettings, siteSettingsSchema } from '../src/schemas/settings.ts';

describe('readSiteSettings', () => {
  it('completa con los valores por defecto lo que no está guardado', () => {
    const settings = readSiteSettings({});
    expect(settings.siteName).toEqual(DEFAULT_SETTINGS.siteName);
    expect(settings.enabledLocales).toEqual(['es', 'en']);
    expect(settings.regionalFormats).toEqual({ es: 'es', en: 'en-US' });
    expect(settings.latestPostsCount).toBe(6);
  });

  it('conserva lo guardado y normaliza los colores', () => {
    const settings = readSiteSettings({ colorPrimary: '#abcdef', regionalFormats: { es: 'es-MX' } });
    expect(settings.colorPrimary).toBe('#ABCDEF');
    expect(settings.regionalFormats).toEqual({ es: 'es-MX', en: 'en-US' });
  });

  it('exige que el idioma principal esté activo', () => {
    const result = siteSettingsSchema.safeParse({ defaultLocale: 'en', enabledLocales: ['es'] });
    expect(result.success).toBe(false);
  });

  it('exige los textos obligatorios en el idioma principal', () => {
    const result = siteSettingsSchema.safeParse({ siteName: { en: 'My site' } });
    expect(result.success).toBe(false);
  });

  it('un texto opcional, si se usa, va en el idioma principal', () => {
    expect(siteSettingsSchema.safeParse({ tagline: { en: 'Only English' } }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ tagline: { es: 'Lema' } }).success).toBe(true);
  });

  it('la página «Acerca de» es opcional y, si se usa, va en el idioma principal', () => {
    expect(readSiteSettings({}).about).toBeUndefined();
    expect(siteSettingsSchema.safeParse({ about: { en: 'About us' } }).success).toBe(false);
    expect(readSiteSettings({ about: { es: '## Quiénes somos' } }).about).toEqual({ es: '## Quiénes somos' });
  });

  it('rechaza idiomas repetidos, zonas horarias y colores inválidos', () => {
    expect(siteSettingsSchema.safeParse({ enabledLocales: ['es', 'es'] }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ timeZone: 'Marte/Olympus' }).success).toBe(false);
    expect(siteSettingsSchema.safeParse({ colorPrimary: 'azul' }).success).toBe(false);
  });
});
