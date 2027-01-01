// Contenido a pantalla completa en Chromium real: la página solo muestra el texto; el
// botón «Editar contenido» abre el editor sobre toda la ventana, desde donde se guarda.
import { beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import { preferences } from '#lib/preferences.svelte.ts';
import Harness from './testing/ContentScreenHarness.svelte';

beforeEach(() => {
  i18n.locale = 'es';
  preferences.editorMode = 'visual';
});

describe('ContentScreen', () => {
  it('la página muestra el contenido sin editor; «Editar contenido» lo abre a toda la ventana', async () => {
    const screen = await render(Harness, { props: { initial: 'Hola **mundo**' } });
    await expect.element(screen.getByText('mundo')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Contenido' })).not.toBeInTheDocument();

    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    const modal = screen.getByRole('dialog', { name: 'Mi post' });
    await expect.element(modal).toBeVisible();
    const box = modal.element().getBoundingClientRect();
    expect(box.width).toBe(window.innerWidth);
    expect(box.height).toBe(window.innerHeight);
    await expect.element(modal.getByRole('textbox', { name: 'Contenido' })).toHaveFocus();
  });

  it('se guarda desde la pantalla completa y, al cerrar, la página muestra lo escrito', async () => {
    const screen = await render(Harness, { props: { initial: 'Hola' } });
    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    const modal = screen.getByRole('dialog', { name: 'Mi post' });
    const save = modal.getByRole('button', { name: 'Guardar' });
    await expect.element(save).toBeDisabled();

    await userEvent.keyboard('{End} y adiós');
    await expect.element(save).toBeEnabled();
    await save.click();
    await expect.element(screen.getByTestId('saves')).toHaveTextContent('1');
    await expect.element(screen.getByTestId('saved')).toHaveTextContent('Hola y adiós');
    await expect.element(save).toBeDisabled();

    await modal.getByRole('button', { name: 'Cerrar' }).click();
    await expect.element(modal).not.toBeInTheDocument();
    expect(screen.container.querySelector('.preview')?.textContent).toContain('Hola y adiós');

    // Cerrado con ✕, vuelve a abrirse (bind:open).
    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    await expect.element(modal).toBeVisible();
    await userEvent.keyboard('{Escape}');
  });

  it('cerrar, título, formato y «Guardar» van en una sola barra', async () => {
    const screen = await render(Harness, { props: { initial: 'Hola' } });
    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    const modal = screen.getByRole('dialog', { name: 'Mi post' });
    const bar = modal.getByRole('toolbar', { name: 'Formato' }).element().parentElement;
    expect(bar?.contains(modal.getByRole('button', { name: 'Cerrar' }).element())).toBe(true);
    expect(bar?.contains(modal.getByRole('heading', { name: 'Mi post' }).element())).toBe(true);
    expect(bar?.contains(modal.getByRole('button', { name: 'Guardar' }).element())).toBe(true);
    expect(bar?.contains(modal.getByRole('button', { name: 'Markdown' }).element())).toBe(true);
  });

  it('con cambios, salir pregunta: sin guardar deja el texto como estaba; guardar y salir lo guarda', async () => {
    const screen = await render(Harness, { props: { initial: 'Hola' } });
    const modal = screen.getByRole('dialog', { name: 'Mi post' });
    const confirm = screen.getByRole('dialog', { name: '¿Guardar los cambios?' });

    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    await userEvent.keyboard('{End} mundo');
    await modal.getByRole('button', { name: 'Cerrar' }).click();
    await expect.element(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect.element(modal).not.toBeInTheDocument();
    expect(screen.container.querySelector('.preview')?.textContent?.trim()).toBe('Hola');
    await expect.element(screen.getByTestId('saves')).toHaveTextContent('0');

    // Con Escape también pregunta; «Cancelar» sigue en el editor.
    await screen.getByRole('button', { name: 'Editar contenido' }).click();
    await userEvent.keyboard('{End} otra vez');
    await userEvent.keyboard('{Escape}');
    await expect.element(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    await expect.element(modal).toBeVisible();

    await modal.getByRole('button', { name: 'Cerrar' }).click();
    await confirm.getByRole('button', { name: 'Guardar y salir' }).click();
    await expect.element(modal).not.toBeInTheDocument();
    await expect.element(screen.getByTestId('saves')).toHaveTextContent('1');
    await expect.element(screen.getByTestId('saved')).toHaveTextContent('Hola otra vez');
  });
});
