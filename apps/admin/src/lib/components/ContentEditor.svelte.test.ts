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

  it('un contenido que el editor cambiaría se abre en Markdown con un aviso, sin tocarlo', async () => {
    // Dos listas seguidas con distinta viñeta: el editor visual las uniría en una.
    const table = '* uno\n+ dos';
    const ui = await setup(table);
    await expect.element(ui.screen.getByText(i18n.t.posts.editor.unsupported)).toBeVisible();
    await expect.element(ui.screen.getByRole('button', { name: 'Markdown' })).toHaveAttribute('aria-pressed', 'true');
    await expect.element(page.getByRole('textbox', { name: 'Contenido' })).toHaveValue(table);
    // Pedir la vista visual no la abre mientras el texto siga así.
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

  it('el tachado de la barra llega como ~~', async () => {
    const ui = await setup();
    await ui.editor.click();
    await ui.screen.getByRole('button', { name: 'Tachado' }).click();
    await userEvent.keyboard('viejo');
    await expect.element(ui.value).toHaveTextContent('~~viejo~~');
  });

  it('inserta una tabla; Tab avanza de celda y agrega fila al final; Enter baja', async () => {
    const ui = await setup();
    await ui.editor.click();
    await ui.screen.getByRole('button', { name: 'Tabla' }).click();
    const text = () => ui.value.element().textContent ?? '';
    await userEvent.keyboard('Nombre{Tab}Edad{Tab}Nota');
    await expect.poll(text).toContain('| Nombre | Edad | Nota |\n| --- | --- | --- |');
    // Tab pasa a la fila siguiente; Enter baja a la celda de abajo.
    await userEvent.keyboard('{Tab}Ana{Enter}Luis');
    await expect.poll(text).toContain('| Ana |  |  |\n| Luis |  |  |');
    // En la última celda, Tab agrega una fila.
    await userEvent.keyboard('{Tab}{Tab}{Tab}Eva');
    await expect.poll(text).toContain('| Luis |  |  |\n| Eva |  |  |');
    await ui.screen.getByRole('button', { name: 'Alinear la columna a la derecha' }).click();
    await expect.poll(text).toContain('| ---: | --- | --- |');
    await ui.screen.getByRole('button', { name: 'Quitar tabla' }).click();
    await expect.poll(text).not.toContain('|');
  });

  it('el pie de foto de una imagen seleccionada se guarda como su título', async () => {
    const ui = await setup('![Foto](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg)');
    // El archivo no existe en la prueba: se ve el aviso en su lugar, y se selecciona igual.
    await ui.editor.getByText(/Archivo no encontrado/).click();
    const caption = ui.screen.getByLabelText('Pie de foto');
    await expect.element(caption).toBeVisible();
    await caption.fill('El equipo');
    await expect.poll(() => ui.value.element().textContent).toBe(
      '![Foto](media:0f8fad5b-d9cb-469f-a165-70867728950e.jpg "El equipo")',
    );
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

  it('se expande a toda la ventana y vuelve a su tamaño con el botón o con Escape', async () => {
    const ui = await setup('Hola');
    await ui.screen.getByRole('button', { name: 'Expandir editor' }).click();
    const shrink = ui.screen.getByRole('button', { name: 'Reducir editor' });
    await expect.element(shrink).toHaveAttribute('aria-pressed', 'true');
    // El editor cubre la ventana y sigue con el foco para escribir.
    const field = ui.editor.element().closest('.field');
    expect(field?.getBoundingClientRect().height).toBe(window.innerHeight);
    expect(field?.getBoundingClientRect().width).toBe(window.innerWidth);
    await expect.element(ui.editor).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    const expand = ui.screen.getByRole('button', { name: 'Expandir editor' });
    await expect.element(expand).toHaveAttribute('aria-pressed', 'false');
    await expect.element(expand).toHaveFocus();
    expect(ui.editor.element().closest('.field')?.getBoundingClientRect().height).toBeLessThan(window.innerHeight);
    await expand.click();
    await ui.screen.getByRole('button', { name: 'Reducir editor' }).click();
    await expect.element(ui.screen.getByRole('button', { name: 'Expandir editor' })).toBeVisible();
  });
});
