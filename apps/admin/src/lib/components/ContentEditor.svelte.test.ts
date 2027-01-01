// Editor de contenido de los posts en Chromium real: vista visual por defecto, vista
// Markdown con números de línea, y el Markdown que recibe el padre.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import { preferences } from '#lib/preferences.svelte.ts';
import Harness from './testing/ContentEditorHarness.svelte';

beforeEach(() => {
  i18n.locale = 'es';
  preferences.editorMode = 'visual';
});

async function setup(initial = '', replacement = '') {
  const screen = await render(Harness, { props: { initial, replacement } });
  return {
    screen,
    editor: screen.getByRole('textbox', { name: 'Contenido' }),
    value: screen.getByTestId('value'),
    changes: screen.getByTestId('changes'),
  };
}

describe('ContentEditor', () => {
  it('abre en la vista visual y no reescribe el Markdown al abrir', async () => {
    const ui = await setup('* uno\n* dos\n\n__negrita__');
    await expect.element(ui.editor).toBeVisible();
    await expect.element(ui.editor.getByText('negrita')).toBeVisible();
    await expect.element(ui.screen.getByRole('button', { name: 'Visual' })).toHaveAttribute('aria-pressed', 'true');
    // Solo abrir no cambia el texto (que el editor escribiría con `-` y `**`).
    await expect.element(ui.changes).toHaveTextContent('0');
  });

  it('lo escrito con la barra llega al padre como Markdown', async () => {
    const ui = await setup();
    await ui.editor.click();
    await ui.screen.getByRole('button', { name: 'Negrita' }).click();
    await userEvent.keyboard('Hola');
    await expect.element(ui.value).toHaveTextContent('**Hola**');
    await ui.screen.getByRole('button', { name: 'Negrita' }).click();
    await userEvent.keyboard(' mundo');
    await expect.element(ui.value).toHaveTextContent('**Hola** mundo');
  });

  it('los atajos de Markdown crean bloques mientras se escribe', async () => {
    const ui = await setup();
    await ui.editor.click();
    await userEvent.keyboard('## Título{Enter}- uno{Enter}dos');
    await expect.element(ui.value).toHaveTextContent('## Título - uno - dos');
    await expect.element(ui.editor.getByRole('heading', { name: 'Título' })).toBeVisible();
  });

  it('al deshacer todo, el padre recibe el texto original tal cual', async () => {
    const ui = await setup('* uno');
    await ui.editor.getByText('uno').click();
    await userEvent.keyboard('{End}!');
    await expect.element(ui.value).toHaveTextContent('- uno!');
    await ui.screen.getByRole('button', { name: 'Deshacer' }).click();
    await expect.element(ui.value).toHaveTextContent('* uno');
  });

  it('agrega un enlace desde el diálogo y completa la dirección', async () => {
    const ui = await setup();
    await ui.editor.click();
    await ui.screen.getByRole('button', { name: 'Enlace' }).click();
    const modal = ui.screen.getByRole('dialog', { name: 'Enlace' });
    await expect.element(modal).toBeVisible();
    await modal.getByLabelText('Dirección').fill('example.com');
    await modal.getByLabelText('Texto').fill('Mi sitio');
    await modal.getByRole('button', { name: 'Aplicar' }).click();
    await expect.element(ui.value).toHaveTextContent('[Mi sitio](https://example.com)');
  });

  it('rechaza un enlace que no es una dirección', async () => {
    const ui = await setup();
    await ui.editor.click();
    await ui.screen.getByRole('button', { name: 'Enlace' }).click();
    const modal = ui.screen.getByRole('dialog', { name: 'Enlace' });
    await modal.getByLabelText('Dirección').fill('javascript:alert(1)');
    await modal.getByRole('button', { name: 'Aplicar' }).click();
    await expect.element(modal.getByRole('alert')).toBeVisible();
    await expect.element(ui.changes).toHaveTextContent('0');
  });

  it('un contenido con tabla se abre en Markdown con un aviso, sin perder nada', async () => {
    const table = '| a | b |\n| - | - |\n| 1 | 2 |';
    const ui = await setup(table);
    await expect.element(ui.screen.getByText(i18n.t.posts.editor.unsupported)).toBeVisible();
    await expect.element(ui.screen.getByRole('button', { name: 'Markdown' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(page.getByRole('textbox', { name: 'Contenido' })).toHaveValue(table);
    // Pedir la vista visual no la abre mientras siga la tabla.
    await ui.screen.getByRole('button', { name: 'Visual' }).click();
    await expect.element(ui.screen.getByRole('button', { name: 'Markdown' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(ui.changes).toHaveTextContent('0');
  });

  it('un cambio desde fuera reemplaza el contenido del editor visual', async () => {
    const ui = await setup('Texto viejo', 'Texto **nuevo**');
    await expect.element(ui.editor.getByText('Texto viejo')).toBeVisible();
    await ui.screen.getByRole('button', { name: 'Reemplazar desde fuera' }).click();
    await expect.element(ui.editor.getByText('nuevo')).toBeVisible();
    await expect.element(ui.editor.getByText('Texto viejo')).not.toBeInTheDocument();
    // Lo reemplazado no se puede deshacer hacia el texto anterior.
    await expect.element(ui.screen.getByRole('button', { name: 'Deshacer' })).toBeDisabled();
  });

  it('la vista Markdown numera las líneas, colorea los símbolos y se recuerda', async () => {
    const ui = await setup('## Hola\n\n[Sitio](https://example.com)');
    await ui.screen.getByRole('button', { name: 'Markdown' }).click();
    const textarea = page.getByRole('textbox', { name: 'Contenido' });
    await expect.element(textarea).toHaveValue('## Hola\n\n[Sitio](https://example.com)');
    const lines = [...document.querySelectorAll('pre .line[data-n]')].map((el) => el.getAttribute('data-n'));
    expect(lines).toEqual(['1', '2', '3']);
    expect(document.querySelector('pre .t-marker')?.textContent).toBe('##');
    expect(document.querySelector('pre .t-url')?.textContent).toBe('https://example.com');
    expect(preferences.editorMode).toBe('markdown');

    await textarea.fill('Otro');
    await expect.element(ui.value).toHaveTextContent('Otro');
  });
});
