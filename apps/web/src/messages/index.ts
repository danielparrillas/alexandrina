import type { Locale } from '@repo/shared/locales';
import { en } from './en.ts';
import { es } from './es.ts';

/**
 * Tipo común de los textos del sitio. Si falta una clave en un idioma,
 * `pnpm typecheck` falla. Para agregar un idioma, crea su archivo y súmalo a `messages`.
 */
export type Messages = {
  nav: {
    skipToContent: string;
    home: string;
    sections: string;
    languageSwitcher: string;
    currentLanguage: string;
    breadcrumb: string;
  };
  home: {
    sections: string;
    latestPosts: string;
    noPosts: string;
    exploreSections: string;
    sectionsIntro: string;
    latestIntro: string;
  };
  section: {
    empty: string;
    posts: string;
    count: (count: number) => string;
  };
  post: {
    publishedOn: (date: string) => string;
    updatedOn: (date: string) => string;
    by: (author: string) => string;
    backToSection: (section: string) => string;
    videoFallbackTitle: string;
    read: string;
  };
  footer: {
    contact: string;
    social: string;
    copyright: (year: string, holder: string) => string;
  };
  about: {
    title: string;
  };
  notFound: {
    title: string;
    body: string;
    backHome: string;
  };
};

export const messages = { es, en } satisfies Record<Locale, Messages>;
