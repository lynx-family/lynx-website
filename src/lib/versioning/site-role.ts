export type SiteRole = 'stable' | 'development' | 'archive' | 'mainline';

/** Use the current entry's declared docs_link, even on a different Rspress mount. */
export function resolveSiteRole(current: string, docsLink: string): SiteRole {
  if (current === 'next') return docsLink === '/' ? 'mainline' : 'development';
  return docsLink === '/' ? 'stable' : 'archive';
}
