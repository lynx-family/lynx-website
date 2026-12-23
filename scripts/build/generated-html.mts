import type { Dirent } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { unescape as decodeEscapes } from 'node:querystring';

export { decodeEscapes };

export async function collectHtmlFiles(dir: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }

  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return collectHtmlFiles(entryPath);
      if (entry.isFile() && entry.name.endsWith('.html')) return [entryPath];
      return [];
    }),
  );
  return nested.flat();
}

export type GeneratedPage = {
  siteUrl: string;
  base: string;
  /** Unencoded HTML output filename relative to the deployment base. */
  pagePath: string;
};

// Match the route shape Rspress serves: `foo.html` and `foo/index.html`
// both resolve to `/foo`.
export function normalizeGeneratedRoute(route: string): string {
  // Strip only the terminal index so index/index.html stays distinct from home.
  const rooted = `/${route}`.replace(/[\\/]+/g, '/');
  return (
    rooted
      .replace(/\.html$/, '')
      .replace(/\/index$/, '')
      .replace(/\/$/, '') || '/'
  );
}

/** Resolve only URLs inside this deployment, relative to the published page. */
export function generatedLinkResolver(
  page: GeneratedPage,
  baseHref?: string,
  decodePath = decodeEscapes,
) {
  const siteBase = new URL(page.base, page.siteUrl);
  siteBase.pathname = `${siteBase.pathname.replace(/\/+$/, '')}/`;
  // Match Rspress sitemap encoding. The href itself is already a URL reference.
  const pathname = page.pagePath.split('/').map(encodeURIComponent).join('/');
  const pageUrl = new URL(pathname, siteBase);
  // A document base changes relative URL resolution, never the deployment boundary.
  const documentBase =
    baseHref === undefined ? null : URL.parse(baseHref, pageUrl);
  const linkBase =
    documentBase?.protocol === 'http:' || documentBase?.protocol === 'https:'
      ? documentBase
      : pageUrl;
  const basePrefix = decodeEscapes(siteBase.pathname).replace(/\/+$/, '');

  return (href: string) => {
    try {
      const url = new URL(href, linkBase);
      if (url.origin !== siteBase.origin) return undefined;
      // Strip the exact mount before strict alternate decoding. A literal %
      // in the deployment base must not invalidate an otherwise valid link.
      let relative: string;
      if (url.pathname.startsWith(siteBase.pathname)) {
        relative = decodePath(url.pathname.slice(siteBase.pathname.length));
      } else {
        // Equivalent escapes are allowed, but /next-other is outside /next.
        const decoded = decodePath(url.pathname);
        if (decoded !== basePrefix && !decoded.startsWith(`${basePrefix}/`))
          return undefined;
        relative = decoded.slice(basePrefix.length);
      }
      return { route: normalizeGeneratedRoute(relative), hash: url.hash };
    } catch {
      return undefined;
    }
  };
}

/**
 * Repairs HTML language alternates whose targets are missing from this build.
 * Resource discovery links (Markdown, RSS, etc.) have a separate contract and
 * must never be validated against the HTML route set.
 *
 * These expressions target Rspress-generated, quoted HTML attributes, rather
 * than parsing every page into a DOM during build postprocessing.
 */
export function removeBrokenLanguageAlternates(
  html: string,
  routes: ReadonlySet<string>,
  page: GeneratedPage,
): string {
  // Preserve malformed alternate links rather than removing them.
  const resolveLink = generatedLinkResolver(
    page,
    undefined,
    decodeURIComponent,
  );
  const isMissingLanguageRoute = (tag: string): boolean => {
    const rel = attribute(tag, 'rel')?.toLowerCase().split(/\s+/);
    if (!rel?.includes('alternate') || !attribute(tag, 'hreflang'))
      return false;
    const type = attribute(tag, 'type');
    if (type !== undefined && type.trim().toLowerCase() !== 'text/html') {
      return false;
    }
    const href = attribute(tag, 'href');
    if (!href) return false;

    const target = resolveLink(href);
    return target !== undefined && !routes.has(target.route);
  };

  const withoutBrokenHeadLinks = html.replace(
    /<link\b(?=[^>]*\shreflang\s*=)[^>]*>/gi,
    (tag) => (isMissingLanguageRoute(tag) ? '' : tag),
  );

  // Only language switcher anchors are candidates. Leave ordinary navigation
  // alone; missing language targets become inert entries as in the theme.
  return withoutBrokenHeadLinks.replace(
    /<a\b(?=[^>]*\shreflang\s*=)[^>]*>[\s\S]*?<\/a>/gi,
    (tag) => {
      const openingTag = tag.slice(0, tag.indexOf('>') + 1);
      if (!isMissingLanguageRoute(openingTag)) return tag;
      const disabledOpeningTag = openingTag
        .replace(/^<a\b/i, '<span')
        .replace(/\s+href\s*=\s*(["'])[\s\S]*?\1/i, '')
        .replace(/\s+rel\s*=\s*(["'])[\s\S]*?\1/i, '')
        .replace(/\s+hreflang\s*=\s*(["'])[\s\S]*?\1/i, '')
        .replace(
          /\s+class=["']([^"']*)\brp-link\b([^"']*)["']/,
          ' class="$1$2"',
        )
        .replace(/<span\b/, '<span aria-disabled="true"');
      return (
        disabledOpeningTag +
        tag.slice(openingTag.length).replace(/<\/a>$/i, '</span>')
      );
    },
  );
}

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))?.[2];
}
