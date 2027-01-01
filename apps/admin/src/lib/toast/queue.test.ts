import { describe, expect, it } from 'vitest';
import { MAX_TOASTS, pushToast, type Toast } from './queue.ts';

const toast = (id: number, message = `aviso ${id}`, kind: Toast['kind'] = 'info'): Toast => ({ id, kind, message });

describe('pushToast', () => {
  it('agrega al final', () => {
    expect(pushToast([toast(1)], toast(2)).map((t) => t.id)).toEqual([1, 2]);
  });

  it('un aviso igual reemplaza al anterior en vez de apilarse', () => {
    const list = pushToast([toast(1, 'Guardado', 'success'), toast(2)], toast(3, 'Guardado', 'success'));
    expect(list.map((t) => t.id)).toEqual([2, 3]);
  });

  it('mismo texto con otro tipo no se reemplaza', () => {
    expect(pushToast([toast(1, 'Hola', 'info')], toast(2, 'Hola', 'error'))).toHaveLength(2);
  });

  it(`no muestra más de ${MAX_TOASTS}: se va el más viejo`, () => {
    let list: Toast[] = [];
    for (let id = 1; id <= MAX_TOASTS + 2; id++) list = pushToast(list, toast(id));
    expect(list.map((t) => t.id)).toEqual([3, 4, 5, 6]);
  });
});
