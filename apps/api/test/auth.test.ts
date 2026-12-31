import { describe, expect, it, vi } from 'vitest';
import { ADMIN_ORIGIN, call, createUser, json, sessionCookie, sql } from './helpers.ts';

function base64url(value: object) {
  return btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Simula a Google: el intercambio del código devuelve un id_token con este correo. */
function mockGoogle(email: string) {
  const original = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new Request(input, init).url;
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      const idToken = `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url({
        iss: 'https://accounts.google.com',
        aud: 'test-client-id',
        sub: `google-${email}`,
        email,
        email_verified: true,
        name: 'Cuenta Google',
        picture: 'https://example.com/avatar.png',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      })}.firma`;
      return Response.json({ access_token: 'access', id_token: idToken, expires_in: 3600, token_type: 'Bearer', scope: 'openid email profile' });
    }
    return original(input, init);
  });
}

function cookiesFrom(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

/** Recorre el flujo completo: inicio con Google y regreso a /callback/google. */
async function signInWithGoogle(email: string) {
  mockGoogle(email);
  const start = await call('/auth/admin/sign-in/social', {
    json: { provider: 'google', callbackURL: `${ADMIN_ORIGIN}/`, errorCallbackURL: `${ADMIN_ORIGIN}/login` },
  });
  expect(start.status).toBe(200);
  const { url } = await json<{ url: string }>(start);
  const state = new URL(url).searchParams.get('state');
  expect(new URL(url).searchParams.get('prompt')).toBe('select_account');

  const callback = await call(`/auth/admin/callback/google?code=codigo&state=${state}`, {
    cookie: cookiesFrom(start),
  });
  return callback;
}

describe('autenticación', () => {
  it('rechaza el registro y el acceso con correo y contraseña', async () => {
    const signUp = await call('/auth/admin/sign-up/email', {
      json: { email: 'nuevo@example.com', password: 'contrasena-larga', name: 'Nuevo' },
    });
    const signIn = await call('/auth/admin/sign-in/email', {
      json: { email: 'nuevo@example.com', password: 'contrasena-larga' },
    });
    expect(signUp.status).toBeGreaterThanOrEqual(400);
    expect(signIn.status).toBeGreaterThanOrEqual(400);
    expect(await sql('SELECT count(*) AS n FROM admin_users').first('n')).toBe(0);
  });

  it('una cuenta de Google no autorizada no entra ni crea usuarios', async () => {
    const callback = await signInWithGoogle('desconocida@example.com');
    expect(callback.status).toBe(302);
    const location = callback.headers.get('Location') ?? '';
    expect(location.startsWith(`${ADMIN_ORIGIN}/login`)).toBe(true);
    expect(location).toContain('error=');
    expect(callback.headers.getSetCookie().some((c) => c.startsWith('cms-admin.session_token='))).toBe(false);
    expect(await sql('SELECT count(*) AS n FROM admin_users').first('n')).toBe(0);
    expect(await sql('SELECT count(*) AS n FROM admin_sessions').first('n')).toBe(0);
  });

  it('un correo recién autorizado entra en su primer intento y queda vinculado', async () => {
    const user = await createUser({ email: 'autorizada@example.com', role: 'EDITOR' });
    const callback = await signInWithGoogle('autorizada@example.com');
    expect(callback.status).toBe(302);
    expect(callback.headers.get('Location')).toBe(`${ADMIN_ORIGIN}/`);

    const account = await sql('SELECT provider_id, user_id FROM admin_accounts WHERE user_id = ?', user.id).first<any>();
    expect(account?.provider_id).toBe('google');
    expect(await sql('SELECT count(*) AS n FROM admin_users').first('n')).toBe(1);

    const session = await call('/auth/admin/get-session', { cookie: cookiesFrom(callback) });
    expect((await json(session))?.user?.email).toBe('autorizada@example.com');
  });

  it('un usuario desactivado no puede iniciar sesión', async () => {
    await createUser({ email: 'inactiva@example.com', isActive: false });
    const callback = await signInWithGoogle('inactiva@example.com');
    expect(callback.headers.getSetCookie().some((c) => c.startsWith('cms-admin.session_token=') && !c.includes('Max-Age=0'))).toBe(false);
    expect(await sql('SELECT count(*) AS n FROM admin_sessions').first('n')).toBe(0);
  });

  it('sin sesión, /admin/* responde 401', async () => {
    for (const path of ['/admin/posts', '/admin/sections', '/admin/settings', '/admin/users', '/admin/media', '/admin/site/status']) {
      expect((await call(path)).status, path).toBe(401);
    }
  });

  it('las peticiones que modifican datos exigen el Origin del panel', async () => {
    const user = await createUser({ role: 'ADMIN' });
    const cookie = await sessionCookie(user.id);
    const otherOrigin = await call('/admin/site/publish', { cookie, json: {}, origin: 'https://otro.example.com' });
    const noOrigin = await call('/admin/site/publish', { cookie, json: {}, origin: null });
    expect(otherOrigin.status).toBe(403);
    expect(noOrigin.status).toBe(403);
  });

  it('CORS de /admin solo permite el origen del panel', async () => {
    const allowed = await call('/admin/posts', { method: 'OPTIONS', headers: { Origin: ADMIN_ORIGIN, 'Access-Control-Request-Method': 'POST' }, origin: null });
    const denied = await call('/admin/posts', { method: 'OPTIONS', headers: { Origin: 'https://otro.example.com', 'Access-Control-Request-Method': 'POST' }, origin: null });
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(ADMIN_ORIGIN);
    expect(allowed.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('un usuario desactivado pierde el acceso de inmediato', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const adminCookie = await sessionCookie(admin.id);
    const editor = await createUser({ role: 'EDITOR' });
    const editorCookie = await sessionCookie(editor.id);
    expect((await call('/admin/posts', { cookie: editorCookie })).status).toBe(200);

    const update = await call(`/admin/users/${editor.id}`, { method: 'PATCH', cookie: adminCookie, json: { isActive: false } });
    expect(update.status).toBe(200);
    expect((await call('/admin/posts', { cookie: editorCookie })).status).toBe(401);
    expect(await sql('SELECT count(*) AS n FROM admin_sessions WHERE user_id = ?', editor.id).first('n')).toBe(0);
  });
});
