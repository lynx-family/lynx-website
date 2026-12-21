/**
 * The Guide owns the platform's Quick Start. The site nav, sidebar shortcut
 * and historical subsite bookmarks all send readers to this same page.
 */
export const QUICK_START_PATH = '/guide/start/quick-start';

/** English is served without a locale segment. */
export function getLangPrefix(lang: string) {
  return lang === 'en' ? '' : `/${lang}`;
}

const landings = {
  '/guide': QUICK_START_PATH,
  '/learn': '/learn/gallery',
};

/** Section paths include the reader's language, but never the build mount. */
export const SECTION_ENTRIES = ['en', 'zh'].flatMap((lang) => {
  const prefix = getLangPrefix(lang);
  return Object.entries(landings).map(([entry, landing]) => ({
    lang,
    entry: prefix + entry,
    landing: prefix + landing,
  }));
});

/** Numbered archives do not publish these aliases. */
export function supportsSectionEntries(mountPrefix: string) {
  return mountPrefix === '' || mountPrefix === '/next';
}

/** Rspress links are mount-relative; leave their query and fragment verbatim. */
export function resolveSectionHref(base: string, href: string) {
  if (!supportsSectionEntries(base.replace(/\/$/, ''))) return;
  const [pathname] = href.split(/[?#]/, 1);
  const path = pathname.replace(/\/$/, '');
  const entry = SECTION_ENTRIES.find((item) => item.entry === path);
  if (entry) return entry.landing + href.slice(pathname.length);
}
