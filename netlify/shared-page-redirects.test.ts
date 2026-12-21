import assert from 'node:assert/strict';
import { test } from 'node:test';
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

test('the maintained site publishes both Guide and Learn entries in English and Chinese', () => {
  const sources = new Set(
    sectionEntryRedirects('')
      .trimEnd()
      .split('\n')
      .map((rule) => rule.split(' ')[0]),
  );
  for (const entry of ['/guide', '/learn', '/zh/guide', '/zh/learn']) {
    assert.ok(sources.has(entry), `Missing section entry: ${entry}`);
  }
});
