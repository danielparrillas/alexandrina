import type { Locale } from '@repo/shared/locales';
import { en } from './en.ts';
import { es } from './es.ts';

/**
 * Tipo común de los textos del sitio. Si falta una clave en un idioma,
 * `pnpm typecheck` falla. Para agregar un idioma, crea su archivo y súmalo a `messages`.
 */
export type Messages = {
  nav: {
    languageSwitcher: string;
    skipToContent: string;
  };
  home: {
    sections: string;
    latestPosts: string;
  };
  section: {
    empty: string;
  };
  notFound: {
    title: string;
    body: string;
    backHome: string;
  };
};

export const messages = { es, en } satisfies Record<Locale, Messages>;
