import { useEffect, useState } from 'react';
import { useLang } from '@rspress/core/runtime';
import { getBlogLinks } from '../lib/blog-links';
import {
  useLatestBlog,
  type LatestBlogConfig,
  type LatestBlogResult,
} from './use-latest-blog';

// The maintained feed supplies a title and a site-relative GUID. Older
// feeds can have an unversioned link even when served under a prefix.
function parseFirstFeedEntry(
  xml: string,
): { text: string; path: string } | null {
  const item = new DOMParser()
    .parseFromString(xml, 'application/xml')
    .querySelector('item');
  const text = item?.querySelector('title')?.textContent?.trim();
  if (!text) return null;

  const guid = item?.querySelector('guid')?.textContent?.trim();
  const path = guid?.startsWith('/')
    ? guid
    : pathnameOf(item?.querySelector('link')?.textContent?.trim());
  if (!path) return null;

  return { text, path };
}

function pathnameOf(href?: string) {
  if (!href) return undefined;
  try {
    return new URL(href).pathname;
  } catch {
    return undefined;
  }
}

/**
 * Use the selection returned by useLatestBlog to resolve the badge destination.
 * Only a latest badge whose blog entry is on another mount reads that mount's
 * localized feed. Until a usable item arrives, it links to that blog's index.
 * A pinned post follows its card's destination; an external URL is unchanged.
 *
 * For example, on a Mainline preview at `/next/` with `blogHome: '/'`, the
 * latest badge reads the root feed, but a pinned post still opens on `/next/`.
 */
export const useCanonicalLatestBlog = (
  config?: LatestBlogConfig,
): LatestBlogResult & { remote: boolean } => {
  const local = useLatestBlog(config);
  const lang = useLang();
  const { entry, posts } = getBlogLinks();
  const feed =
    local.selection === 'latest' && entry.remote ? entry.feed(lang) : null;
  // Keep the feed URL so its title is never reused for a different language.
  const [latest, setLatest] = useState<{
    feed: string;
    text: string;
    path: string;
  } | null>(null);

  useEffect(() => {
    setLatest(null);
    if (!feed) return;
    const controller = new AbortController();
    fetch(feed, { signal: controller.signal })
      .then((res) => (res.ok ? res.text() : Promise.reject(res.status)))
      .then((xml) => {
        const item = parseFirstFeedEntry(xml);
        if (item && !controller.signal.aborted) setLatest({ feed, ...item });
      })
      .catch(() => {
        // A failed feed leaves the generic localized link in place.
      });
    return () => controller.abort();
  }, [feed]);

  if (feed) {
    // Never announce a bundled post or the previous language while loading.
    const item = latest?.feed === feed ? latest : null;
    return {
      selection: local.selection,
      blog: null,
      text: item?.text ?? null,
      link: item ? entry.feedArticle(item.path) : entry.index(lang),
      isExternal: false,
      remote: true,
    };
  }

  if (local.selection === 'pinned-post' && posts.remote) {
    return {
      ...local,
      link: local.blog ? posts.article(local.blog.path) : null,
      remote: true,
    };
  }

  return { ...local, remote: false };
};
