import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { ADMIN_ROLES } from '@repo/shared/schemas';
import { betterAuth } from 'better-auth/minimal';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '../db.ts';

/**
 * Única instancia de Better Auth: cuentas del equipo editorial, que entran al
 * panel solo con Google. Tablas `admin_*`, ruta `/auth/admin` y cookie `cms-admin`.
 */
function buildAdminAuth(env: Env) {
  const db = createDb(env);
  const production = env.ENVIRONMENT === 'production';

  return betterAuth({
    baseURL: env.API_URL,
    basePath: '/auth/admin',
    secret: env.ADMIN_AUTH_SECRET,
    trustedOrigins: [env.ADMIN_ORIGIN],
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.adminUsers,
        session: schema.adminSessions,
        account: schema.adminAccounts,
        verification: schema.adminVerifications,
        rateLimit: schema.adminRateLimits,
      },
    }),
    // Sin contraseñas propias.
    emailAndPassword: { enabled: false },
    disabledPaths: ['/sign-up/email', '/sign-in/email'],
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Lista de autorizados: solo entra quien ya existe en admin_users.
        disableSignUp: true,
        prompt: 'select_account',
        // Solo los permisos básicos: correo, nombre y foto.
        disableDefaultScope: true,
        scope: ['openid', 'email', 'profile'],
      },
    },
    // La vinculación con el usuario del mismo correo exige que ese usuario
    // tenga emailVerified: true (requireLocalEmailVerified, activo por defecto).
    // Google no se agrega a trustedProviders.
    account: { accountLinking: { enabled: true } },
    user: {
      additionalFields: {
        role: { type: [...ADMIN_ROLES], required: false, defaultValue: 'EDITOR', input: false },
        isActive: { type: 'boolean', required: false, defaultValue: true, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Rechaza la sesión de un usuario desactivado.
          before: async (session) => {
            const [user] = await db
              .select({ isActive: schema.adminUsers.isActive })
              .from(schema.adminUsers)
              .where(eq(schema.adminUsers.id, session.userId))
              .limit(1);
            if (!user?.isActive) return false;
            return { data: session };
          },
        },
      },
    },
    // La memoria no se comparte entre instancias de Workers: los intentos se cuentan en D1.
    rateLimit: { enabled: true, storage: 'database', modelName: 'rateLimit' },
    advanced: {
      cookiePrefix: 'cms-admin',
      useSecureCookies: production,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: production },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
  });
}

export type AdminAuth = ReturnType<typeof buildAdminAuth>;

// Una instancia por isolate. El objeto `env` puede cambiar entre peticiones,
// así que se reutiliza mientras no cambien los valores que la configuran.
let cached: { key: string; auth: AdminAuth } | undefined;

export function createAdminAuth(env: Env): AdminAuth {
  const key = [
    env.API_URL,
    env.ADMIN_ORIGIN,
    env.ADMIN_AUTH_SECRET,
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.ENVIRONMENT,
  ].join('\n');
  if (cached?.key !== key) cached = { key, auth: buildAdminAuth(env) };
  return cached.auth;
}
