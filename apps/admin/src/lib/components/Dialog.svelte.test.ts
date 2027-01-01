// Dialog y Sheet en Chromium real. Regresión: después de cerrar un diálogo de eliminar
// (con Cancelar, ✕, Escape o clic en el fondo), el siguiente tiene que volver a abrirse y verse.
import { beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import ModalHarness from './testing/ModalHarness.svelte';

type Kind = 'dialog' | 'sheet';
type CloseMethod = 'Cancelar' | '✕' | 'Escape' | 'fondo';

beforeAll(() => {
  i18n.locale = 'es';
});

async function setup(kind: Kind) {
  const screen = await render(ModalHarness, { props: { kind } });
  const modal = screen.getByRole('dialog', { name: 'Eliminar' });
  const state = screen.getByTestId('state');
  return { screen, modal, state };
}

async function close(method: CloseMethod, setupResult: Awaited<ReturnType<typeof setup>>) {
  const { screen, modal } = setupResult;
  if (method === 'Cancelar') await screen.getByRole('button', { name: 'Cancelar' }).click();
  if (method === '✕') await modal.getByRole('button', { name: i18n.t.app.close }).click();
  if (method === 'Escape') await userEvent.keyboard('{Escape}');
  if (method === 'fondo') {
    // Un clic en el fondo llega al propio <dialog> (su ::backdrop), no a su contenido.
    const element = modal.element();
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
}

for (const kind of ['dialog', 'sheet'] as const) {
  describe(kind === 'dialog' ? 'Dialog' : 'Sheet', () => {
    it('empieza cerrado y se abre al pedirlo', async () => {
      const ui = await setup(kind);
      await expect.element(ui.modal).not.toBeInTheDocument();
      await ui.screen.getByRole('button', { name: 'Eliminar primero' }).click();
      await expect.element(ui.modal).toBeVisible();
      await expect.element(ui.modal.getByText('¿Eliminar primero?')).toBeVisible();
      await expect.element(ui.state).toHaveTextContent('abierto');
    });

    for (const method of ['Cancelar', '✕', 'Escape', 'fondo'] as const) {
      it(`después de cerrarlo con ${method}, el siguiente se abre y se ve`, async () => {
        const ui = await setup(kind);
        await ui.screen.getByRole('button', { name: 'Eliminar primero' }).click();
        await expect.element(ui.modal).toBeVisible();

        await close(method, ui);
        // El padre se entera del cierre: si no, el próximo `open = true` no cambiaría nada.
        await expect.element(ui.state).toHaveTextContent('cerrado');
        await expect.element(ui.modal).not.toBeInTheDocument();

        await ui.screen.getByRole('button', { name: 'Eliminar segundo' }).click();
        await expect.element(ui.modal).toBeVisible();
        await expect.element(ui.modal.getByText('¿Eliminar segundo?')).toBeVisible();
        await expect.element(ui.state).toHaveTextContent('abierto');
      });
    }

    it('se ve aunque se vuelva a abrir durante la animación de cierre', async () => {
      const ui = await setup(kind);
      await ui.screen.getByRole('button', { name: 'Eliminar primero' }).click();
      await expect.element(ui.modal).toBeVisible();
      await close('Cancelar', ui);
      await ui.screen.getByRole('button', { name: 'Eliminar segundo' }).click();
      await expect.element(ui.modal).toBeVisible();
      // Terminada la transición, tiene que quedar opaco, no a medio aparecer.
      await expect.poll(() => getComputedStyle(ui.modal.element()).opacity).toBe('1');
    });

    it('abrir y cerrar varias veces seguidas sigue funcionando', async () => {
      const ui = await setup(kind);
      for (const method of ['Escape', 'Cancelar', 'fondo', '✕'] as const) {
        await ui.screen.getByRole('button', { name: 'Eliminar primero' }).click();
        await expect.element(ui.modal).toBeVisible();
        await close(method, ui);
        await expect.element(ui.state).toHaveTextContent('cerrado');
      }
    });
  });
}
