import { describe, expect, it } from 'vitest';
import { mediaFileType, mediaFormatLabel } from './media.ts';

describe('mediaFileType', () => {
  it('distingue PDF, Word, Excel y PowerPoint por la extensión, sin importar mayúsculas', () => {
    expect(mediaFileType('informe.pdf')).toBe('pdf');
    expect(mediaFileType('Acta.DOCX')).toBe('word');
    expect(mediaFileType('datos.xlsx')).toBe('excel');
    expect(mediaFileType('charla.pptx')).toBe('powerpoint');
  });

  it('agrupa las imágenes y deja lo desconocido como "other"', () => {
    expect(mediaFileType('foto.jpeg')).toBe('image');
    expect(mediaFileType('logo.webp')).toBe('image');
    expect(mediaFileType('notas.txt')).toBe('other');
    expect(mediaFileType('sin-extension')).toBe('other');
  });
});

describe('mediaFormatLabel', () => {
  it('muestra la extensión en mayúsculas y JPEG como JPG', () => {
    expect(mediaFormatLabel('Proyecto final.v2.docx')).toBe('DOCX');
    expect(mediaFormatLabel('foto.jpeg')).toBe('JPG');
  });

  it('queda vacía sin extensión', () => {
    expect(mediaFormatLabel('archivo')).toBe('');
    expect(mediaFormatLabel('.oculto')).toBe('');
    expect(mediaFormatLabel('raro.')).toBe('');
  });
});
