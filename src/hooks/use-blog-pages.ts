import { blogRouteKind } from '../lib/blog-routing';
import { useLang, usePages } from '@rspress/core/runtime';

export type BlogItem = {
  title?: string;
  description?: string;
  date?: Date;
  /** Rspress article route, including the locale but not the build mount. */
  path: string;
  authors?: string[];
  /**
   * Custom text to display in badge or banner.
   * Defined in the frontmatter of the blog post.
   */
  badgeText?: string;
  /** Whether this post is promoted in the blog entry banner. */
  featured?: boolean;
  /**
   * The filename of the blog post (without extension).
   * E.g. 'lynx-3-5' for 'lynx-3-5.mdx'
   */
  filename?: string;
};

/**
 * Hook to get all blog pages sorted by date (newest first).
 * Can be used to display blog lists or get the latest blog post.
 */
export const useBlogPages = (): BlogItem[] => {
  const { pages } = usePages();
  const lang = useLang();

  const blogPages = pages
    .filter((page) => page.lang === lang)
    .filter(
      (page) =>
        blogRouteKind(page.routePath) === 'post' &&
        page.frontmatter?.blog_hidden !== true,
    )
    .sort((a, b) => {
      const dateA = a.frontmatter?.date
        ? new Date(a.frontmatter?.date as string)
        : new Date(0);
      const dateB = b.frontmatter?.date
        ? new Date(b.frontmatter?.date as string)
        : new Date(0);
      return dateB.getTime() - dateA.getTime();
    });

  return blogPages.map(
    ({
      frontmatter: { description, date, authors, badge_text, featured },
      routePath,
      title,
    }) => {
      const itemDate = date ? new Date(date as string) : undefined;
      // Extract filename from routePath, e.g. '/en/blog/lynx-3-5' -> 'lynx-3-5'
      const filename = routePath.split('/').pop();
      return {
        date: itemDate,
        description,
        path: routePath,
        title: title,
        authors: authors as string[] | undefined,
        badgeText: badge_text as string | undefined,
        featured: featured === true,
        filename,
      };
    },
  );
};
