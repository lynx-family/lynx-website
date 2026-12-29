import { resolveSiteRole } from './site-role';

/** Only the version metadata used to choose site and blog homes. */
export interface SiteRoutingMetadata {
  current_version: string;
  versions: readonly {
    version_number: string;
    docs_link?: string;
    type?: string;
  }[];
}

export interface SiteRoutingOverrides {
  /** Home of the site serving `/blog` and `/rss`, including `/` for root. */
  blogHome?: string;
}

function requireHome(home: string | undefined, field: string): string {
  if (
    typeof home !== 'string' ||
    !home.startsWith('/') ||
    home.includes('//') ||
    /[?#\\\s\p{Cc}]/u.test(home) ||
    home.split('/').some((segment) => /^(?:\.|%2e){1,2}$/i.test(segment))
  ) {
    throw new Error(
      `${field} must be a rooted site path such as '/' or '/next'`,
    );
  }
  return home;
}

export function resolveSiteRouting(
  { current_version: current, versions }: SiteRoutingMetadata,
  { blogHome }: SiteRoutingOverrides = {},
) {
  if (typeof current !== 'string' || !current.trim()) {
    throw new Error('Missing current_version in route metadata');
  }
  const home = requireHome(
    versions.find((entry) => entry.version_number === current)?.docs_link,
    `docs_link for current version ${current}`,
  );
  const blog =
    blogHome === undefined
      ? requireHome(
          versions.find((entry) => entry.type === 'developing')?.docs_link,
          'docs_link for the developing version',
        )
      : requireHome(blogHome, 'blogHome');

  const sitePrefix = home.replace(/\/$/, '');
  const blogPrefix = blog.replace(/\/$/, '');
  return {
    SITE_BASE: home,
    SITE_ROLE: resolveSiteRole(current, home),
    SITE_BASE_PREFIX: sitePrefix,
    // A host may explicitly select root even when the declared home is root.
    ...(blogHome !== undefined && { BLOG_HOME_EXPLICIT: true as const }),
    BLOG_BASE: blogPrefix,
    BLOG_IS_CROSS_VERSION: blogPrefix !== sitePrefix,
  } as const;
}
