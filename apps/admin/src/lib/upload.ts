import type { ApiErrorBody } from '@repo/shared/schemas';
import type { InferResponseType } from 'hono/client';
import { API_URL, ApiError, api } from './api.ts';

export type MediaItem = InferResponseType<(typeof api.admin.media)['$post'], 201>;

/**
 * Sube un archivo como cuerpo binario. Usa XMLHttpRequest porque `fetch` no
 * informa el progreso de la subida. La API comprueba tipo, tamaño y firma.
 */
export function uploadFile(file: File, onProgress: (fraction: number) => void): Promise<MediaItem> {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ name: file.name, type: file.type || 'application/octet-stream' });
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/admin/media?${params}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status === 201) resolve(body as MediaItem);
      else {
        const error = (body as ApiErrorBody | null)?.error;
        reject(new ApiError(xhr.status, error?.code ?? 'INTERNAL', error?.details));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK'));
    xhr.send(file);
  });
}
