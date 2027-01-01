// Menú en pantallas estrechas, en Chromium real: el botón de la cabecera abre el menú
// en un panel lateral, que se cierra al navegar; en pantallas anchas el botón no se ve.
import FileText from '@lucide/svelte/icons/file-text';
import House from '@lucide/svelte/icons/house';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { i18n } from '#lib/i18n.svelte.ts';
import MobileNav, { type MobileNavItem } from './MobileNav.svelte';

const items: MobileNavItem[] = [
  { href: '#inicio', label: 'Inicio', icon: House, active: false },
  { href: '#posts', label: 'Posts', icon: FileText, active: true },
];

beforeAll(() => {
  i18n.locale = 'es';
});

afterEach(async () => {
  await page.viewport(414, 896);
});

async function setup() {
  await page.viewport(390, 844);
  const screen = await render(MobileNav, { props: { title: 'Mi sitio', items, path: '/posts' } });
  const button = screen.getByRole('button', { name: i18n.t.nav.openMenu });
  const drawer = screen.getByRole('dialog', { name: 'Mi sitio' });
  return { screen, button, drawer };
}

describe('MobileNav', () => {
  it('abre el menú con el botón y marca la página actual', async () => {
    const { button, drawer } = await setup();
    await expect.element(drawer).not.toBeInTheDocument();
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');

    await button.click();
    await expect.element(drawer).toBeVisible();
    await expect.element(button).toHaveAttribute('aria-expanded', 'true');
    await expect.element(drawer.getByRole('link', { name: 'Posts' })).toHaveAttribute('aria-current', 'page');
    await expect.element(drawer.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });

  it('se cierra al tocar un enlace, aunque sea el de la página actual', async () => {
    const { button, drawer } = await setup();
    await button.click();
    await drawer.getByRole('link', { name: 'Posts' }).click();
    await expect.element(drawer).not.toBeInTheDocument();
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');

    // Y vuelve a abrirse después.
    await button.click();
    await expect.element(drawer).toBeVisible();
  });

  it('se cierra cuando cambia la ruta (por ejemplo, con «atrás»)', async () => {
    const { screen, button, drawer } = await setup();
    await button.click();
    await expect.element(drawer).toBeVisible();
    await screen.rerender({ path: '/dashboard' });
    await expect.element(drawer).not.toBeInTheDocument();
  });

  it('en pantalla ancha no muestra el botón y cierra el menú abierto', async () => {
    const { button, drawer } = await setup();
    await button.click();
    await expect.element(drawer).toBeVisible();
    // Oculto, el botón ya no se encuentra por su rol: se guarda el elemento antes.
    const element = button.element();

    await page.viewport(1024, 768);
    await expect.poll(() => getComputedStyle(element).display).toBe('none');
    await expect.element(drawer).not.toBeInTheDocument();
  });
});
