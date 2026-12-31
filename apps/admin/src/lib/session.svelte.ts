import { ADMIN_ROLES, type AdminRole } from '@repo/shared/schemas';
import { API_URL } from './api.ts';

export type PanelUser = { id: string; name: string; email: string; image: string | null; role: AdminRole };

let user = $state<PanelUser | null>(null);
let loaded = $state(false);

function isRole(value: unknown): value is AdminRole {
  return typeof value === 'string' && (ADMIN_ROLES as readonly string[]).includes(value);
}

/**
 * Sesión del panel con Better Auth. Las rutas de autenticación no forman parte
 * de `AppType`, así que se llaman con `fetch`. La cookie la guarda el navegador.
 */
export const session = {
  get user() {
    return user;
  },
  get loaded() {
    return loaded;
  },
  get isAdmin() {
    return user?.role === 'ADMIN';
  },

  async load(): Promise<PanelUser | null> {
    try {
      const response = await fetch(`${API_URL}/auth/admin/get-session`, { credentials: 'include' });
      const body = response.ok ? ((await response.json()) as { user?: Record<string, unknown> } | null) : null;
      const raw = body?.user;
      user =
        raw && raw.isActive === true && isRole(raw.role)
          ? {
              id: String(raw.id),
              name: String(raw.name),
              email: String(raw.email),
              image: typeof raw.image === 'string' ? raw.image : null,
              role: raw.role,
            }
          : null;
    } catch {
      user = null;
    }
    loaded = true;
    return user;
  },

  /** Inicia el acceso con Google. Al volver, Better Auth redirige a /dashboard o, si falla, a /login. */
  async signIn(): Promise<void> {
    const origin = window.location.origin;
    const response = await fetch(`${API_URL}/auth/admin/sign-in/social`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        callbackURL: `${origin}/dashboard`,
        errorCallbackURL: `${origin}/login`,
      }),
    });
    const body = response.ok ? ((await response.json()) as { url?: string }) : {};
    if (!body.url) throw new Error('sign-in');
    window.location.assign(body.url);
  },

  async signOut(): Promise<void> {
    await fetch(`${API_URL}/auth/admin/sign-out`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => undefined);
    user = null;
  },

  /** Cuando la API responde 401, la sesión terminó (por ejemplo, al desactivar al usuario). */
  expire(): void {
    user = null;
  },
};
