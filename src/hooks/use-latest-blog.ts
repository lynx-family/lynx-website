import { useBlogPages, type BlogItem } from './use-blog-pages';

export type LatestBlogConfig = {
  /**
   * Specify a blog post by its filename (without extension) to use instead of the latest.
   * E.g. 'lynx-3-5' for 'lynx-3-5.mdx'
   */
  filename?: string;
  /**
   * Use an external link instead of a blog post.
   */
  externalLink?: string;
  /**
   * Custom text to display when using external link.
   */
  externalText?: string;
};

/**
 * How the badge chooses its content, in order of precedence:
 * - `external`: `externalLink` supplies the URL, even if `filename` is also set.
 * - `pinned-post`: `filename` selects one visible post in the current language.
 *   If it is missing or hidden, the badge has no link and stays pinned.
 * - `latest`: with neither option set, select the newest visible post by date
 *   in the current language.
 */
export type BlogSelection = 'external' | 'pinned-post' | 'latest';

export type LatestBlogResult = {
  /** Requested selection, even when no matching post is available. */
  selection: BlogSelection;
  /**
   * The blog item (null if using external link or not found)
   */
  blog: BlogItem | null;
  /**
   * The text to display in the badge
   */
  text: string | null;
  /**
   * The link to navigate to
   */
  link: string | null;
  /**
   * Whether this is an external link
   */
  isExternal: boolean;
};

/** Resolve the requested selection using this build's page data. */
export const useLatestBlog = (config?: LatestBlogConfig): LatestBlogResult => {
  const blogPages = useBlogPages();

  if (config?.externalLink) {
    return {
      selection: 'external',
      blog: null,
      text: config.externalText || null,
      link: config.externalLink,
      isExternal: true,
    };
  }

  const filename = config?.filename;
  const selection = filename ? 'pinned-post' : 'latest';
  const blog =
    (selection === 'pinned-post'
      ? blogPages.find((post) => post.filename === filename)
      : blogPages[0]) ?? null;

  return {
    selection,
    blog,
    text: blog?.badgeText || blog?.title || null,
    link: blog?.path ?? null,
    isExternal: false,
  };
};
