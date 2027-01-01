import { MEDIA_FORMATS, mediaExtension, type ApiErrorCode, type MediaKind } from '@repo/shared/schemas';

/** Estado de un archivo en el diálogo de subida. */
export type UploadStatus = 'pending' | 'uploading' | 'done' | 'error';

/**
 * Comprobación previa, con las mismas reglas que la API (tipo por extensión y
 * tamaño máximo): así un archivo que sería rechazado no llega a enviarse.
 * La firma del contenido la sigue comprobando la API.
 */
export function checkFile(file: { name: string; size: number }, kind?: MediaKind): ApiErrorCode | null {
  const ext = mediaExtension(file.name);
  if (!ext) return 'MEDIA_TYPE_NOT_ALLOWED';
  const format = MEDIA_FORMATS[ext];
  if (kind && format.kind !== kind) return 'MEDIA_TYPE_NOT_ALLOWED';
  if (file.size <= 0) return 'MEDIA_LENGTH_REQUIRED';
  if (file.size > format.maxBytes) return 'MEDIA_TOO_LARGE';
  return null;
}

/** Subidas simultáneas: varias a la vez, sin saturar la conexión. */
export const UPLOAD_CONCURRENCY = 3;

/**
 * Procesa `items` con `worker`, como mucho `concurrency` a la vez, en orden de llegada.
 * Un fallo no detiene a los demás: cada `worker` maneja sus propios errores.
 */
export async function runQueue<T>(
  items: readonly T[],
  worker: (item: T) => Promise<void>,
  concurrency = UPLOAD_CONCURRENCY,
): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      try {
        await worker(item);
      } catch {
        // El worker informa su error; la cola sigue con el siguiente.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
}
