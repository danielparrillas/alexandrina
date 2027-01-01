// Diálogo de subida en Chromium real: soltar archivos, avance de cada uno y errores por archivo.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import type { MediaItem } from '#lib/upload.ts';
import UploadHarness from './testing/UploadHarness.svelte';

// El componente usa el cliente de la API (errores y subida real), que lee estas variables.
vi.mock('$app/env/public', () => ({ PUBLIC_API_URL: 'http://localhost:8787', PUBLIC_MEDIA_URL: 'http://localhost:8787/media' }));

beforeAll(() => {
  i18n.locale = 'es';
});

type Pending = { file: File; progress: (fraction: number) => void; finish: () => void; fail: () => void };

/** Subida falsa: cada llamada queda en `calls` hasta que la prueba la termina. */
function fakeUpload() {
  const calls: Pending[] = [];
  const upload = (file: File, progress: (fraction: number) => void) =>
    new Promise<MediaItem>((resolve, reject) => {
      calls.push({
        file,
        progress,
        finish: () => resolve({ originalName: file.name } as MediaItem),
        fail: () => reject(new Error('falla')),
      });
    });
  return { calls, upload };
}

const png = (name: string) => new File([new Uint8Array(200)], name, { type: 'image/png' });

async function setup(options: { multiple?: boolean } = {}) {
  const fake = fakeUpload();
  const screen = await render(UploadHarness, { props: { upload: fake.upload, multiple: options.multiple ?? true } });
  await screen.getByRole('button', { name: 'Abrir subida' }).click();
  const modal = screen.getByRole('dialog', { name: i18n.t.media.upload });
  await expect.element(modal).toBeVisible();
  return { screen, modal, fake };
}

/** Suelta archivos sobre la zona de arrastre, como al arrastrarlos desde el escritorio. */
function drop(zone: Element, files: File[]) {
  const data = new DataTransfer();
  for (const file of files) data.items.add(file);
  for (const type of ['dragenter', 'dragover', 'drop']) {
    zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
  }
}

describe('UploadDialog', () => {
  it('muestra los formatos admitidos y el aviso de archivos públicos', async () => {
    const { modal } = await setup();
    await expect.element(modal.getByText(i18n.t.media.allowed)).toBeVisible();
    await expect.element(modal.getByText(i18n.t.media.publicWarning)).toBeVisible();
  });

  it('al soltar archivos, cada uno muestra su propio avance y su resultado', async () => {
    const { screen, modal, fake } = await setup();
    drop(modal.getByText(i18n.t.media.dropHere).element(), [png('uno.png'), png('dos.png')]);

    await expect.poll(() => fake.calls.length).toBe(2);
    fake.calls[0]?.progress(0.5);
    fake.calls[1]?.progress(0.25);
    await expect.element(modal.getByText('50 %')).toBeVisible();
    await expect.element(modal.getByText('25 %')).toBeVisible();

    fake.calls[0]?.finish();
    await expect.element(modal.getByText(i18n.t.media.status.done)).toBeVisible();
    await expect.element(modal.getByText('1 de 2 subidos')).toBeVisible();
    await expect.element(screen.getByTestId('uploaded')).toHaveTextContent('uno.png');

    fake.calls[1]?.fail();
    await expect.element(modal.getByText(i18n.t.errors.INTERNAL)).toBeVisible();
    // Al terminar todas, la lista sigue a la vista hasta cerrar el diálogo.
    await expect.element(modal.getByText('uno.png')).toBeVisible();
    await expect.element(modal.getByText('dos.png')).toBeVisible();
  });

  it('un archivo no permitido se marca al momento y no se envía', async () => {
    const { modal, fake } = await setup();
    drop(modal.getByText(i18n.t.media.dropHere).element(), [new File(['<svg/>'], 'dibujo.svg'), png('bien.png')]);

    await expect.element(modal.getByText(i18n.t.errors.MEDIA_TYPE_NOT_ALLOWED)).toBeVisible();
    await expect.poll(() => fake.calls.map((call) => call.file.name)).toEqual(['bien.png']);
  });

  it('con un solo archivo permitido, toma solo el primero', async () => {
    const { modal, fake } = await setup({ multiple: false });
    drop(modal.getByText(i18n.t.media.dropHereOne).element(), [png('primero.png'), png('segundo.png')]);

    await expect.poll(() => fake.calls.length).toBe(1);
    await expect.element(modal.getByText('segundo.png')).not.toBeInTheDocument();
  });

  it('al volver a abrirlo sin subidas en curso, la lista empieza vacía', async () => {
    const { screen, modal, fake } = await setup();
    drop(modal.getByText(i18n.t.media.dropHere).element(), [png('uno.png')]);
    await expect.poll(() => fake.calls.length).toBe(1);
    fake.calls[0]?.finish();
    await expect.element(modal.getByText(i18n.t.media.status.done)).toBeVisible();

    await modal.getByRole('button', { name: i18n.t.app.close }).first().click();
    await expect.element(modal).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Abrir subida' }).click();
    await expect.element(modal).toBeVisible();
    await expect.element(modal.getByText('uno.png')).not.toBeInTheDocument();
  });
});
