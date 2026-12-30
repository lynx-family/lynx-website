/**
 * Per-page Open Graph / Twitter Card meta tags, injected from the theme so the
 * correct (unique) image and canonical URL are emitted per route.
 *
 * The theme owns OG meta entirely — the global `pluginOpenGraph` was removed
 * from rspress.config.ts to avoid duplicate `og:image` tags that confuse
 * crawlers (some take the first tag and ignore later overrides).
 *
 * Image selection is deterministic via `selectOg()` in shared-og-config.ts and
 * matches the assets emitted at build time by `scripts/og/generate.ts`.
 */
import {
  Head,
  cleanUrlByConfig,
  useLang,
  useLocation,
  usePage,
  useSite,
  withBase,
} from '@rspress/core/runtime';
import { OG_BASE, getCover, ogAbsolute, selectOg } from '@og-config';
import { blogIndexPath, blogRouteKind } from '@/lib/blog-routing';

const TWITTER_SITE = '@LynxJS_org';
/** Keep og:description bounded — blog descriptions can be long. */
const DESCRIPTION_MAX = 120;

function clamp(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// The adapter selects a file below its declared home. Let the output
// checker report an invalid selection without interrupting article rendering.
function mountedBlogImage(path: string) {
  const home = OG_BASE.replace(/\/$/, '') + '/';
  if (!path.startsWith(home)) return;
  const relative = path.slice(home.length);
  if (!relative || relative.startsWith('/')) return;
  return withBase('/') + relative;
}

export default function OgHead() {
  const { pathname } = useLocation();
  const lang = useLang();
  const { page } = usePage();
  const { site } = useSite();

  const routeKind = blogRouteKind(pathname);
  // Give host selectors the directory route even on direct /blog/index.html visits.
  const selection = selectOg(
    routeKind === 'index' ? blogIndexPath(lang) : pathname,
    lang,
  );
  const imagePath = routeKind
    ? mountedBlogImage(selection.imagePath)
    : selection.imagePath;
  const image = imagePath ? ogAbsolute(imagePath) : undefined;
  const canonical = ogAbsolute(`${OG_BASE}${cleanUrlByConfig(pathname)}`);
  const isBlog = selection.kind === 'blog';

  const frontmatter = (page.frontmatter ?? {}) as Record<string, unknown>;
  const title =
    (page.title as string) ||
    (frontmatter.title as string) ||
    site?.title ||
    'Lynx';

  // Blog: bounded frontmatter description. Docs: the subsite/site description.
  let description = isBlog
    ? clamp(frontmatter.description, DESCRIPTION_MAX)
    : undefined;
  if (!isBlog) {
    const cover =
      selection.kind === 'cover' ? getCover(selection.value) : undefined;
    description =
      (cover && (lang === 'zh' ? cover.descriptionZh : cover.description)) ||
      site?.description ||
      undefined;
  }

  return (
    <Head>
      <link rel="canonical" href={canonical} />
      <meta property="og:site_name" content={site?.title || 'Lynx'} />
      <meta property="og:title" content={title} />
      {description ? (
        <meta property="og:description" content={description} />
      ) : null}
      <meta property="og:type" content={isBlog ? 'article' : 'website'} />
      <meta property="og:url" content={canonical} />
      {image ? <meta property="og:image" content={image} /> : null}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content={TWITTER_SITE} />
      <meta name="twitter:title" content={title} />
      {description ? (
        <meta name="twitter:description" content={description} />
      ) : null}
      {image ? <meta name="twitter:image" content={image} /> : null}
    </Head>
  );
}
