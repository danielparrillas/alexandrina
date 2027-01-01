// Visor de imágenes en Chromium real: se abre con la imagen elegida, se cierra y vuelve a abrirse con otra.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import type { MediaItem } from '#lib/upload.ts';
import ImagePreviewHarness from './testing/ImagePreviewHarness.svelte';

// El componente arma la dirección de la imagen con el cliente de la API, que lee estas variables.
vi.mock('$app/env/public', () => ({ PUBLIC_API_URL: 'http://localhost:8787', PUBLIC_MEDIA_URL: 'https://media.example.com' }));

beforeAll(() => {
  i18n.locale = 'es';
});

const item = (name: string, key: string) => ({ originalName: name, key, size: 2048 }) as MediaItem;
const ITEMS = [item('playa.png', '0f8fad5b-d9cb-469f-a165-70867728950e.png'), item('monte.webp', '7c9e6679-7425-40de-944b-e07fc1f90ae7.webp')];

describe('ImagePreview', () => {
  it('muestra la imagen elegida en grande, con su dirección original y el botón de copiar', async () => {
    const screen = await render(ImagePreviewHarness, { props: { items: ITEMS } });
    await screen.getByRole('button', { name: 'Ver playa.png' }).click();

    const modal = screen.getByRole('dialog', { name: 'playa.png' });
    await expect.element(modal).toBeVisible();
    await expect.element(modal.getByRole('img', { name: 'playa.png' })).toHaveAttribute('src', `https://media.example.com/${ITEMS[0]?.key}`);
    await expect.element(modal.getByRole('link', { name: i18n.t.media.openOriginal })).toHaveAttribute('target', '_blank');

    await modal.getByRole('button', { name: i18n.t.media.copyLink }).click();
    await expect.element(screen.getByTestId('copied')).toHaveTextContent('playa.png');
  });

  it('después de cerrarlo con Escape, se abre con otra imagen', async () => {
    const screen = await render(ImagePreviewHarness, { props: { items: ITEMS } });
    await screen.getByRole('button', { name: 'Ver playa.png' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'playa.png' })).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();

    await screen.getByRole('button', { name: 'Ver monte.webp' }).click();
    const modal = screen.getByRole('dialog', { name: 'monte.webp' });
    await expect.element(modal).toBeVisible();
    await expect.element(modal.getByRole('img', { name: 'monte.webp' })).toBeVisible();
  });
});
