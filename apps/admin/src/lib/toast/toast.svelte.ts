import { pushToast, type Toast, type ToastKind } from './queue.ts';

let items = $state<Toast[]>([]);
let nextId = 1;

function show(kind: ToastKind, message: string): number {
  const id = nextId++;
  items = pushToast(items, { id, kind, message });
  return id;
}

/**
 * Avisos del panel. `Toaster` (en el layout) los muestra y los cierra solos; para
 * los errores al cargar una página sigue usándose `.alert`, que no se va.
 */
export const toast = {
  get items(): readonly Toast[] {
    return items;
  },
  success: (message: string) => show('success', message),
  info: (message: string) => show('info', message),
  warning: (message: string) => show('warning', message),
  error: (message: string) => show('error', message),
  dismiss(id: number) {
    items = items.filter((t) => t.id !== id);
  },
  clear() {
    items = [];
  },
};
