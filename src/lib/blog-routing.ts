import type { SiteRole } from './versioning';

/** Localized blog index route, without a build mount. */
export function blogIndexPath(lang: string) {
  return lang === 'zh' ? '/zh/blog/' : '/blog/';
}

export function blogFeedPath(lang: string) {
  return lang === 'zh' ? '/rss/blog-rss-zh.xml' : '/rss/blog-rss.xml';
}

/** Older feeds mix unmounted paths with already versioned public URLs. */
export function legacyBlogHref(prefix: string, link: string) {
  if (/^(https?:)?\/\//.test(link)) return link;
  const path = link.startsWith('/') ? link : `/${link}`;
  return /^\/(?:next|\d+\.\d+)(?=\/|$)/.test(path) ? path : prefix + path;
}

/** Classify a router path after Rspress has removed the build mount. */
export function blogRouteKind(href: string): 'index' | 'post' | undefined {
  const path = href.split(/[?#]/, 1)[0];
  const match = /^\/(?:zh\/)?blog(?:\/(.*))?$/.exec(path);
  if (!match) return undefined;
  const slug = match[1]?.replace(/\/$/, '');
  return !slug || slug === 'index' || slug === 'index.html' ? 'index' : 'post';
}

export function isVisibleBlogPost(page: {
  routePath: string;
  frontmatter?: Record<string, unknown>;
}) {
  return (
    blogRouteKind(page.routePath) === 'post' &&
    page.frontmatter?.blog_hidden !== true
  );
}

/**
 * Resolve the maintained blog entry and the home of locally listed posts
 * from the host's routing configuration and the actual Rspress mount.
 * On Mainline, posts stay on that mount even when the entry points elsewhere.
 */
export function resolveBlogRouting(
  site: {
    SITE_ROLE: SiteRole;
    BLOG_BASE: string;
    BLOG_IS_CROSS_VERSION: boolean;
    BLOG_HOME_EXPLICIT?: boolean;
  },
  mountBase: string,
) {
  const mount = mountBase.replace(/\/$/, '');
  const local = { prefix: mount, remote: false };
  const configured = {
    prefix: site.BLOG_BASE,
    remote: site.BLOG_BASE !== mount,
  };
  const mainline = site.SITE_ROLE === 'mainline';
  // An explicit home can delegate the entry even when both sites declare '/'.
  const entry =
    mainline && !site.BLOG_HOME_EXPLICIT && !site.BLOG_IS_CROSS_VERSION
      ? local
      : configured;
  return { entry, posts: mainline ? local : entry };
}
