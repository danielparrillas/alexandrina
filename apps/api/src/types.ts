import type { AdminRole } from '@repo/shared/schemas';
import type { AdminAuth } from './auth/admin.ts';
import type { Db } from './db.ts';

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: AdminRole;
  isActive: boolean;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: Db;
    auth: AdminAuth;
    /** Solo en las rutas protegidas por `requireAdmin`. */
    user: SessionUser;
  };
};
