import { cleanUrlByConfig, withBase } from '@rspress/core/runtime';
import { siteRouting } from '@route-config';
import {
  blogRouteKind,
  resolveBlogRouting,
  blogIndexPath,
  blogFeedPath,
  legacyBlogHref,
} from './blog-routing';

function getBlogRouting() {
  return resolveBlogRouting(siteRouting, withBase('/'));
}

// Native anchors and feed requests need public URLs. Router navigation
// continues to take unmounted paths.
export function getBlogLinks() {
  const { entry, posts } = getBlogRouting();
  return {
    entry: {
      remote: entry.remote,
      index: (lang: string) => entry.prefix + blogIndexPath(lang),
      feed: (lang: string) => entry.prefix + blogFeedPath(lang),
      feedArticle: (path: string) => legacyBlogHref(entry.prefix, path),
    },
    posts: {
      remote: posts.remote,
      index: (lang: string) => posts.prefix + blogIndexPath(lang),
      article: (path: string) => posts.prefix + path,
    },
  };
}

/** Local targets go through BaseLink, which applies the current mount. */
export function remoteBlogHref(href: string) {
  const kind = blogRouteKind(href);
  if (!kind) return;
  const { entry, posts } = getBlogRouting();
  const target = kind === 'index' ? entry : posts;
  if (!target.remote) return;
  // Preserve historical release URLs (including /blog/index.html). A
  // delegated entry on a build with local posts uses its clean index URL.
  return target.prefix + (posts.remote ? href : cleanUrlByConfig(href));
}
