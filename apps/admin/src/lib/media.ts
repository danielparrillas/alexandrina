import { mediaExtension } from '@repo/shared/schemas';

/** Tipo de archivo que se distingue en la biblioteca: cada uno tiene su icono y su color. */
export type MediaFileType = 'image' | 'pdf' | 'word' | 'excel' | 'powerpoint' | 'other';

const FILE_TYPES = {
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  avif: 'image',
  pdf: 'pdf',
  docx: 'word',
  xlsx: 'excel',
  pptx: 'powerpoint',
} as const satisfies Record<NonNullable<ReturnType<typeof mediaExtension>>, MediaFileType>;

/** Tipo del archivo según la extensión de su nombre. */
export function mediaFileType(fileName: string): MediaFileType {
  const ext = mediaExtension(fileName);
  return ext ? FILE_TYPES[ext] : 'other';
}

/** Etiqueta corta del formato ("PDF", "DOCX"); vacía si el nombre no tiene extensión. */
export function mediaFormatLabel(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) return '';
  const ext = fileName.slice(dot + 1).toUpperCase();
  return ext === 'JPEG' ? 'JPG' : ext;
}
