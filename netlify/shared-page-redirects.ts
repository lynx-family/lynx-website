import { writeFileSync } from 'node:fs';
import { SITE_BASE_PREFIX } from '../shared-route-config.ts';
import {
  QUICK_START_PATH,
  SECTION_ENTRIES,
  supportsSectionEntries,
} from '../src/lib/site-paths.ts';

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

/** Exact section entries on the two maintained mounts; archives opt in separately. */
export function sectionEntryRedirects(
  mount: string,
  entries: readonly { entry: string; landing: string }[] = SECTION_ENTRIES,
): string {
  if (!supportsSectionEntries(mount)) return '';
  const rules: string[] = [];
  for (const { entry, landing } of entries) {
    // Production strips /next when proxying; direct preview requests retain it.
    for (const sourceMount of mount ? ['', mount] : ['']) {
      rules.push(`${sourceMount}${entry} ${mount}${landing} 302!`);
    }
  }
  return rules.join('\n') + '\n';
}

if (require.main === module) {
  writeFileSync(
    'doc_build/_redirects',
    sectionEntryRedirects(SITE_BASE_PREFIX) +
      sharedPageRedirects(SITE_BASE_PREFIX),
  );
}
