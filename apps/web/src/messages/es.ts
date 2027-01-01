import type { Messages } from './index.ts';

export const es: Messages = {
  nav: {
    skipToContent: 'Saltar al contenido',
    home: 'Inicio',
    sections: 'Secciones',
    languageSwitcher: 'Idioma',
    currentLanguage: 'idioma actual',
    breadcrumb: 'Estás en',
  },
  home: {
    sections: 'Secciones',
    latestPosts: 'Últimas publicaciones',
    noPosts: 'Todavía no hay publicaciones.',
    exploreSections: 'Explorar secciones',
    sectionsIntro: 'Elige un tema para ver todo lo publicado.',
    latestIntro: 'Lo más reciente del sitio.',
  },
  section: {
    empty: 'Todavía no hay publicaciones en esta sección.',
    posts: 'Publicaciones',
    count: (count) => (count === 1 ? '1 publicación' : `${count} publicaciones`),
  },
  post: {
    publishedOn: (date) => `Publicado el ${date}`,
    updatedOn: (date) => `Actualizado el ${date}`,
    by: (author) => `Por ${author}`,
    backToSection: (section) => `Volver a ${section}`,
    videoFallbackTitle: 'Video de YouTube',
    read: 'Leer',
  },
  footer: {
    contact: 'Contacto',
    social: 'Redes sociales',
    copyright: (year, holder) => `© ${year} ${holder}`,
  },
  about: {
    title: 'Acerca de',
  },
  notFound: {
    title: 'Página no encontrada',
    body: 'La página que buscas no existe o cambió de dirección.',
    backHome: 'Volver al inicio',
  },
};
