import type { MediaExtension } from '@repo/shared/schemas';

/** Bytes del inicio que se guardan para comprobar la firma. */
export const HEAD_BYTES = 64;
/** Bytes del final que se guardan para leer el directorio central de un ZIP (Office). */
export const TAIL_BYTES = 1024 * 1024;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

/**
 * Comprueba que los primeros bytes correspondan a la extensión. No se confía en
 * el tipo declarado por el navegador.
 */
export function headMatches(ext: MediaExtension, head: Uint8Array): boolean {
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case 'png':
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'webp':
      return ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 4) === 'WEBP';
    case 'avif': {
      if (ascii(head, 4, 4) !== 'ftyp') return false;
      const boxSize = Math.min(head.length, ((head[0] ?? 0) << 24) | ((head[1] ?? 0) << 16) | ((head[2] ?? 0) << 8) | (head[3] ?? 0));
      for (let offset = 8; offset + 4 <= boxSize; offset += 4) {
        const brand = ascii(head, offset, 4);
        if (brand === 'avif' || brand === 'avis') return true;
      }
      return false;
    }
    case 'pdf':
      return ascii(head, 0, 5) === '%PDF-';
    case 'docx':
    case 'xlsx':
    case 'pptx':
      return startsWith(head, [0x50, 0x4b, 0x03, 0x04]);
  }
}

const OFFICE_FOLDER: Record<'docx' | 'xlsx' | 'pptx', string> = {
  docx: 'word/',
  xlsx: 'xl/',
  pptx: 'ppt/',
};

function u16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function u32(bytes: Uint8Array, offset: number): number {
  return (u16(bytes, offset) | (u16(bytes, offset + 2) << 16)) >>> 0;
}

/**
 * Lee los nombres del directorio central de un ZIP a partir de su final.
 * Devuelve `null` si el final no contiene un directorio central completo.
 */
export function zipEntryNames(tail: Uint8Array, totalSize: number): string[] | null {
  // Fin del directorio central: firma 0x06054b50, a lo sumo 65 557 bytes del final.
  let eocd = -1;
  for (let i = tail.length - 22; i >= Math.max(0, tail.length - 65_557); i--) {
    if (u32(tail, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const cdSize = u32(tail, eocd + 12);
  const cdOffset = u32(tail, eocd + 16);
  const tailStart = totalSize - tail.length;
  if (cdOffset === 0xffffffff || cdOffset < tailStart || cdOffset + cdSize > totalSize) return null;

  const names: string[] = [];
  const decoder = new TextDecoder();
  let p = cdOffset - tailStart;
  const end = p + cdSize;
  while (p + 46 <= end) {
    if (u32(tail, p) !== 0x02014b50) return null;
    const nameLength = u16(tail, p + 28);
    const extraLength = u16(tail, p + 30);
    const commentLength = u16(tail, p + 32);
    names.push(decoder.decode(tail.subarray(p + 46, p + 46 + nameLength)));
    p += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

/**
 * Un documento de Office válido tiene `[Content_Types].xml` y la carpeta de su
 * tipo, y no contiene macros (`vbaProject.bin`), aunque se haya renombrado un `.docm`.
 */
export function officeContentMatches(ext: 'docx' | 'xlsx' | 'pptx', names: string[]): boolean {
  if (!names.includes('[Content_Types].xml')) return false;
  if (!names.some((name) => name.startsWith(OFFICE_FOLDER[ext]))) return false;
  return !names.some((name) => /(^|\/)vba(project\.bin|data\.xml)$/i.test(name));
}

export function isOffice(ext: MediaExtension): ext is 'docx' | 'xlsx' | 'pptx' {
  return ext === 'docx' || ext === 'xlsx' || ext === 'pptx';
}

/** Nombre original saneado para `Content-Disposition`. */
export function contentDisposition(ext: MediaExtension, originalName: string): string | undefined {
  if (!(ext === 'pdf' || isOffice(ext))) return undefined;
  const type = ext === 'pdf' ? 'inline' : 'attachment';
  const clean = originalName.replace(/[\\/\r\n\t"]/g, '_').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || `document.${ext}`;
  const fallback = clean.normalize('NFKD').replace(/[^\x20-\x7e]/g, '_');
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

/** Cuenta los bytes de un flujo y guarda su final, sin copiar el archivo completo en memoria. */
export class StreamInspector {
  bytes = 0;
  private tailChunks: Uint8Array[] = [];
  private tailLength = 0;

  push(chunk: Uint8Array): void {
    this.bytes += chunk.length;
    this.tailChunks.push(chunk);
    this.tailLength += chunk.length;
    while (this.tailChunks.length > 1 && this.tailLength - (this.tailChunks[0]?.length ?? 0) >= TAIL_BYTES) {
      this.tailLength -= this.tailChunks.shift()?.length ?? 0;
    }
  }

  tail(): Uint8Array {
    const out = new Uint8Array(this.tailLength);
    let offset = 0;
    for (const chunk of this.tailChunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }
}
