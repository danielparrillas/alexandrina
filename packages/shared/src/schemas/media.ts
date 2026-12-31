import { z } from 'zod';

export const MEDIA_KINDS = ['IMAGE', 'DOCUMENT'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

const MB = 1024 * 1024;

/**
 * Formatos admitidos. No hay SVG, HTML, ejecutables ni documentos con macros
 * (`.docm`, `.xlsm`, `.pptm`). Los videos son enlaces de YouTube, no archivos.
 */
export const MEDIA_FORMATS = {
  jpg: { kind: 'IMAGE', mimeType: 'image/jpeg', maxBytes: 5 * MB },
  jpeg: { kind: 'IMAGE', mimeType: 'image/jpeg', maxBytes: 5 * MB },
  png: { kind: 'IMAGE', mimeType: 'image/png', maxBytes: 5 * MB },
  webp: { kind: 'IMAGE', mimeType: 'image/webp', maxBytes: 5 * MB },
  avif: { kind: 'IMAGE', mimeType: 'image/avif', maxBytes: 5 * MB },
  pdf: { kind: 'DOCUMENT', mimeType: 'application/pdf', maxBytes: 25 * MB },
  docx: {
    kind: 'DOCUMENT',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    maxBytes: 25 * MB,
  },
  xlsx: {
    kind: 'DOCUMENT',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    maxBytes: 25 * MB,
  },
  pptx: {
    kind: 'DOCUMENT',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    maxBytes: 25 * MB,
  },
} as const satisfies Record<string, { kind: MediaKind; mimeType: string; maxBytes: number }>;

export type MediaExtension = keyof typeof MEDIA_FORMATS;

export function mediaExtension(fileName: string): MediaExtension | undefined {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  return Object.hasOwn(MEDIA_FORMATS, ext) ? (ext as MediaExtension) : undefined;
}

/** Parámetros de `POST /admin/media`: el archivo va como cuerpo binario. */
export const mediaUploadQuerySchema = z.object({
  name: z.string().trim().min(1).max(255),
  type: z.string().trim().min(1).max(255),
});

export const mediaListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(40),
  kind: z.enum(MEDIA_KINDS).optional(),
  q: z.string().trim().max(100).optional(),
});

/** ID de YouTube: exactamente 11 caracteres de [A-Za-z0-9_-]. */
export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
