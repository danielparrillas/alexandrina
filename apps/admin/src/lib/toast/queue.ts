/** Avisos breves que aparecen en una esquina y se van solos (toasts). */
export type ToastKind = 'success' | 'info' | 'warning' | 'error';

export type Toast = { id: number; kind: ToastKind; message: string };

/** Cuántos se ven a la vez: el más viejo se va al llegar uno nuevo. */
export const MAX_TOASTS = 4;

/** Cuánto tardan en irse solos, en ms. Los errores y advertencias duran más, para leerlos. */
export const TOAST_DURATION: Record<ToastKind, number> = {
  success: 4000,
  info: 5000,
  warning: 7000,
  error: 8000,
};

/**
 * Agrega un aviso. Si ya hay uno igual (mismo tipo y texto), se reemplaza en vez de
 * apilarse: guardar dos veces seguidas no deja dos «Cambios guardados.».
 */
export function pushToast(list: readonly Toast[], toast: Toast): Toast[] {
  const rest = list.filter((t) => !(t.kind === toast.kind && t.message === toast.message));
  return [...rest, toast].slice(-MAX_TOASTS);
}
