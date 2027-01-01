import type { AdminRole } from '@repo/shared/schemas';

/** Campos del formulario de usuario, igual al crear y al editar. */
export type UserForm = { email: string; name: string; role: AdminRole };

export function emptyUserForm(): UserForm {
  return { email: '', name: '', role: 'EDITOR' };
}

/** Lo que se envía al autorizar un correo: sin espacios y el correo en minúsculas, como se guarda. */
export function userCreatePayload(form: UserForm): UserForm {
  return { email: form.email.trim().toLowerCase(), name: form.name.trim(), role: form.role };
}

/**
 * Solo los campos que cambiaron respecto al usuario guardado; `null` si no cambió
 * nada (la API rechaza un PATCH vacío). El correo no se puede cambiar.
 */
export function userChanges(original: UserForm, form: UserForm): { name?: string; role?: AdminRole } | null {
  const changes: { name?: string; role?: AdminRole } = {};
  const name = form.name.trim();
  if (name !== original.name) changes.name = name;
  if (form.role !== original.role) changes.role = form.role;
  return Object.keys(changes).length > 0 ? changes : null;
}
