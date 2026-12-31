import type { Locale } from '@repo/shared/locales';
import { en } from './en.ts';
import { es } from './es.ts';

/**
 * Tipo común de los textos del panel. Si falta una clave en un idioma,
 * `pnpm typecheck` falla. Para agregar un idioma, crea su archivo y súmalo a `messages`.
 */
export type Messages = {
  app: {
    title: string;
  };
  login: {
    signInWithGoogle: string;
    noAccess: string;
  };
  language: {
    label: string;
  };
};

export const messages = { es, en } satisfies Record<Locale, Messages>;
