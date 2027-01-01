import { describe, expect, it } from 'vitest';
import { checkFile, runQueue } from './upload-queue.ts';

const MB = 1024 * 1024;

describe('checkFile', () => {
  it('acepta imágenes y documentos dentro de su tamaño máximo', () => {
    expect(checkFile({ name: 'foto.JPG', size: 2 * MB })).toBeNull();
    expect(checkFile({ name: 'informe.pdf', size: 20 * MB })).toBeNull();
  });

  it('rechaza extensiones no permitidas y archivos demasiado grandes o vacíos', () => {
    expect(checkFile({ name: 'dibujo.svg', size: 10 })).toBe('MEDIA_TYPE_NOT_ALLOWED');
    expect(checkFile({ name: 'sin-extension', size: 10 })).toBe('MEDIA_TYPE_NOT_ALLOWED');
    expect(checkFile({ name: 'foto.png', size: 6 * MB })).toBe('MEDIA_TOO_LARGE');
    expect(checkFile({ name: 'vacio.png', size: 0 })).toBe('MEDIA_LENGTH_REQUIRED');
  });

  it('con un tipo fijo, rechaza los del otro tipo', () => {
    expect(checkFile({ name: 'informe.pdf', size: 10 }, 'IMAGE')).toBe('MEDIA_TYPE_NOT_ALLOWED');
    expect(checkFile({ name: 'foto.webp', size: 10 }, 'IMAGE')).toBeNull();
  });
});

describe('runQueue', () => {
  it('nunca supera el límite de tareas simultáneas y las procesa todas', async () => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    await runQueue(
      [1, 2, 3, 4, 5, 6, 7],
      async (n) => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5 * (n % 3)));
        running--;
        done.push(n);
      },
      3,
    );
    expect(peak).toBe(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('un fallo no detiene a los demás', async () => {
    const done: number[] = [];
    await runQueue([1, 2, 3], async (n) => {
      if (n === 1) throw new Error('falla');
      done.push(n);
    }, 1);
    expect(done).toEqual([2, 3]);
  });
});
