import { writeFileSync } from 'node:fs';
import { QUICK_START_PATH, SITE_BASE_PREFIX } from '../shared-route-config.ts';

// Historical URL prefixes stay fixed even when the live subsite list changes.
const LEGACY_SHARED_SUBSITES = ['ai', 'react', 'rspeedy', 'lynx-ui'];
const LEGACY_SHARED_PAGES = {
  'quick-start': QUICK_START_PATH,
  'integrate-with-existing-apps': '/guide/start/integrate-with-existing-apps',
  'tutorial-gallery': '/learn/gallery',
  'tutorial-product-detail': '/learn/product-detail',
};

// The production proxy strips the mount before asking a branch for a page.
// A redirect from that branch must put its public mount back in Location.
export function sharedPageRedirects(sitePrefix: string): string {
  const mounts = [['', sitePrefix]];
  if (sitePrefix) {
    // Direct visits to a branch or preview keep the public prefix.
    mounts.push([sitePrefix, sitePrefix]);
  } else {
    // Production sees /next bookmarks before proxying to main.
    mounts.push(['/next', '/next']);
  }

  const rules: string[] = [];
  for (const [from, to] of mounts) {
    for (const locale of ['', '/zh']) {
      for (const subsite of LEGACY_SHARED_SUBSITES) {
        for (const [slug, target] of Object.entries(LEGACY_SHARED_PAGES)) {
          const source = `${from}${locale}/${subsite}/start/${slug}`;
          for (const ext of ['', '.html', '.md']) {
            rules.push(`${source}${ext} ${to}${locale}${target}${ext} 301!`);
          }
        }
      }
    }
  }
  return rules.join('\n') + '\n';
}

if (require.main === module) {
  writeFileSync('doc_build/_redirects', sharedPageRedirects(SITE_BASE_PREFIX));
}
