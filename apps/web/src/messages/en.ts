import type { Messages } from './index.ts';

export const en: Messages = {
  nav: {
    skipToContent: 'Skip to content',
    home: 'Home',
    sections: 'Sections',
    languageSwitcher: 'Language',
    currentLanguage: 'current language',
    breadcrumb: 'You are here',
  },
  home: {
    sections: 'Sections',
    latestPosts: 'Latest posts',
    noPosts: 'There are no posts yet.',
    exploreSections: 'Explore sections',
    sectionsIntro: 'Pick a topic to see everything published.',
    latestIntro: 'The latest from the site.',
  },
  section: {
    empty: 'There are no posts in this section yet.',
    posts: 'Posts',
    count: (count) => (count === 1 ? '1 post' : `${count} posts`),
  },
  post: {
    publishedOn: (date) => `Published on ${date}`,
    updatedOn: (date) => `Updated on ${date}`,
    by: (author) => `By ${author}`,
    backToSection: (section) => `Back to ${section}`,
    videoFallbackTitle: 'YouTube video',
    read: 'Read',
  },
  footer: {
    contact: 'Contact',
    social: 'Social media',
    copyright: (year, holder) => `© ${year} ${holder}`,
  },
  about: {
    title: 'About',
  },
  notFound: {
    title: 'Page not found',
    body: 'The page you are looking for does not exist or has moved.',
    backHome: 'Back to home',
  },
};
