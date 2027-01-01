// Avisos (toasts) en Chromium real: se ven, se anuncian, se cierran y quedan sobre los diálogos.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import { toast } from '#lib/toast/toast.svelte.ts';
import Harness from './testing/ToastHarness.svelte';

beforeAll(() => {
  i18n.locale = 'es';
});

afterEach(() => toast.clear());

describe('Toaster', () => {
  it('muestra el aviso y se anuncia: los errores como alert, el resto como status', async () => {
    const screen = await render(Harness);
    await screen.getByRole('button', { name: 'Éxito' }).click();
    await expect.element(page.getByRole('status').getByText('Cambios guardados.')).toBeVisible();
    await screen.getByRole('button', { name: 'Error' }).click();
    await expect.element(page.getByRole('alert').getByText('Revisa los campos marcados.')).toBeVisible();
  });

  it('se cierra con su botón', async () => {
    const screen = await render(Harness);
    await screen.getByRole('button', { name: 'Éxito' }).click();
    const item = page.getByRole('status');
    await expect.element(item).toBeVisible();
    await item.getByRole('button', { name: i18n.t.app.dismiss }).click();
    await expect.element(item).not.toBeInTheDocument();
  });

  it('guardar dos veces no apila dos avisos iguales', async () => {
    const screen = await render(Harness);
    await screen.getByRole('button', { name: 'Éxito' }).click();
    await screen.getByRole('button', { name: 'Éxito' }).click();
    await expect.element(page.getByText('Cambios guardados.')).toBeVisible();
    expect(toast.items).toHaveLength(1);
  });

  it('se va solo pasado su tiempo', async () => {
    const screen = await render(Harness);
    await screen.getByRole('button', { name: 'Éxito' }).click();
    await expect.element(page.getByText('Cambios guardados.')).toBeVisible();
    await expect.element(page.getByText('Cambios guardados.'), { timeout: 6000 }).not.toBeInTheDocument();
  });

  it('un aviso lanzado con un diálogo abierto se ve sobre él', async () => {
    const screen = await render(Harness);
    await screen.getByRole('button', { name: 'Abrir diálogo' }).click();
    const modal = page.getByRole('dialog', { name: 'Diálogo' });
    await expect.element(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Avisar' }).click();
    const item = page.getByText('Desde el diálogo');
    await expect.element(item).toBeVisible();
    // Está en la capa superior (popover), abierta después del diálogo.
    expect(document.querySelector('.toaster')?.matches(':popover-open')).toBe(true);
  });
});
