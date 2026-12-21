import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveSectionHref } from '../src/lib/site-paths';
import {
  sectionEntryRedirects,
  sharedPageRedirects,
} from './shared-page-redirects';

function rulesFor(prefix: string) {
  const rules = new Map<string, string>();
  for (const line of sharedPageRedirects(prefix).trim().split('\n')) {
    const [from, to, status] = line.split(' ');
    assert.equal(status, '301!');
    assert.ok(!rules.has(from), `duplicate redirect: ${from}`);
    rules.set(from, to);
  }
  return rules;
}

test('production handles root and /next bookmarks before subsite migrations', () => {
  const rules = rulesFor('');
  assert.equal(
    rules.get('/react/start/quick-start'),
    '/guide/start/quick-start',
  );
  assert.equal(
    rules.get('/next/zh/lynx-ui/start/tutorial-gallery.md'),
    '/next/zh/learn/gallery.md',
  );
  assert.ok(!rules.has('/react/start/build-with-app-framework'));
});

test('development restores the stripped prefix and preserves direct links', () => {
  const rules = rulesFor('/next');
  assert.equal(
    rules.get('/ai/start/integrate-with-existing-apps'),
    '/next/guide/start/integrate-with-existing-apps',
  );
  assert.equal(
    rules.get('/next/rspeedy/start/tutorial-product-detail.html'),
    '/next/learn/product-detail.html',
  );
});

test('archive bookmarks stay on the same version through either entry point', () => {
  const rules = rulesFor('/4.2');
  for (const path of [
    '/react/start/quick-start',
    '/4.2/react/start/quick-start',
  ]) {
    assert.equal(rules.get(path), '/4.2/guide/start/quick-start');
  }
  assert.ok(!rules.has('/next/react/start/quick-start'));
});

test('section entries keep the locale and public mount on direct and proxied requests', () => {
  const fixture = [
    { entry: '/guide', landing: '/guide/overview' },
    { entry: '/zh/guide', landing: '/zh/guide/start' },
  ];
  const rules = (mount: string) =>
    new Set(sectionEntryRedirects(mount, fixture).trimEnd().split('\n'));
  assert.deepEqual(
    rules(''),
    new Set(['/guide /guide/overview 302!', '/zh/guide /zh/guide/start 302!']),
  );
  assert.deepEqual(
    rules('/next'),
    new Set([
      '/guide /next/guide/overview 302!',
      '/next/guide /next/guide/overview 302!',
      '/zh/guide /next/zh/guide/start 302!',
      '/next/zh/guide /next/zh/guide/start 302!',
    ]),
  );
  assert.equal(sectionEntryRedirects('/4.2', fixture), '');
});

test('direct visits and in-app links open the same localized section landing', () => {
  const suffix = '?explorer-platform=android&ref=a%26b%23c#install';
  for (const mount of ['', '/next']) {
    const rules = new Set(sectionEntryRedirects(mount).trimEnd().split('\n'));
    for (const lang of ['', '/zh']) {
      for (const [entry, landing] of [
        ['/guide', '/guide/start/quick-start'],
        ['/learn', '/learn/gallery'],
      ]) {
        const path = lang + entry;
        const target = lang + landing;
        assert.ok(rules.has(`${mount}${path} ${mount}${target} 302!`));
        for (const pathname of [path, path + '/']) {
          assert.equal(
            resolveSectionHref(mount + '/', pathname + suffix),
            target + suffix,
          );
        }
      }
    }
  }
});

test('the section fallback leaves archives and other missing pages alone', () => {
  for (const [base, pathname] of [
    ['/4.3/', '/guide'],
    ['/', '/learn/missing'],
    ['/next/', '/zh/guide/missing'],
    ['/next/', '/guide.html'],
  ]) {
    assert.equal(resolveSectionHref(base, pathname), undefined);
  }
});
