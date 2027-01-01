import type { MediaKind } from '@repo/shared/schemas';
import { errorText } from './errors.ts';
import { i18n } from './i18n.svelte.ts';
import { checkFile, runQueue, type UploadStatus } from './upload-queue.ts';
import { uploadFile, type MediaItem } from './upload.ts';

export type UploadEntry = { id: number; file: File; status: UploadStatus; progress: number; error: string };

type UploadFn = (file: File, onProgress: (fraction: number) => void) => Promise<MediaItem>;

/**
 * Subidas en curso y recientes. Vive fuera de los componentes: cerrar el panel de
 * subida, cambiar de página o cerrar el selector de archivos no las detiene, y al
 * volver a abrirlo se ve cómo siguen.
 */
export class UploadQueue {
  entries = $state<UploadEntry[]>([]);
  #nextId = 0;
  #upload: UploadFn;

  constructor(upload: UploadFn = uploadFile) {
    this.#upload = upload;
  }

  /** Archivos que esperan o se están subiendo. */
  get active(): number {
    return this.entries.filter((entry) => entry.status === 'pending' || entry.status === 'uploading').length;
  }

  get done(): number {
    return this.entries.filter((entry) => entry.status === 'done').length;
  }

  /** Sin subidas en curso, quita las terminadas: la próxima tanda empieza con la lista vacía. */
  clearIfIdle() {
    if (this.active === 0) this.entries = [];
  }

  /**
   * Agrega archivos y los sube. Los que no pasan la comprobación previa quedan con
   * su error y no se envían. `onuploaded` recibe cada archivo subido al terminar.
   */
  async add(files: File[], options: { kind?: MediaKind; onuploaded?: (item: MediaItem) => void } = {}) {
    if (files.length === 0) return;
    const ids = files.map((file) => {
      const code = checkFile(file, options.kind);
      const id = this.#nextId++;
      this.entries.push({ id, file, status: code ? 'error' : 'pending', progress: 0, error: code ? i18n.t.errors[code] : '' });
      return id;
    });
    // Las entradas del estado (con proxy), para que cada cambio se vea en la lista.
    const queued = this.entries.filter((entry) => ids.includes(entry.id) && entry.status === 'pending');
    await runQueue(queued, async (entry) => {
      entry.status = 'uploading';
      try {
        const created = await this.#upload(entry.file, (fraction) => (entry.progress = fraction));
        entry.progress = 1;
        entry.status = 'done';
        options.onuploaded?.(created);
      } catch (e) {
        entry.status = 'error';
        entry.error = errorText(e);
      }
    });
  }
}

/** La cola de todo el panel. */
export const uploads = new UploadQueue();
