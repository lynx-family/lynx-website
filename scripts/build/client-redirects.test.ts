import assert from 'node:assert/strict';
import test from 'node:test';
import { clientRedirects } from '../../client-redirects.ts';
import { resolveClientRedirect } from '../../theme/utils/resolve-client-redirect.ts';

test('explicit target query and fragment independently replace the bookmark state', () => {
  const location = { pathname: '/old', search: '?tab=ios', hash: '#old' };
  for (const [suffix, search, hash] of [
    ['', '?tab=ios', '#old'],
    ['?v=1', '?v=1', '#old'],
    ['#new?section', '?tab=ios', '#new?section'],
    ['?v=1#new', '?v=1', '#new'],
    ['?#', '', ''],
  ]) {
    assert.deepEqual(
      resolveClientRedirect(location, { to: '/article' + suffix }),
      {
        navigation: 'router',
        to: { pathname: '/article', search, hash },
      },
    );
    const archive = '/4.1/article.html';
    assert.deepEqual(
      resolveClientRedirect(location, {
        navigation: 'document',
        to: archive + suffix,
      }),
      {
        navigation: 'document',
        href: archive + search + hash,
      },
    );
  }
  assert.equal(resolveClientRedirect(location, { to: '/old' }), undefined);
  // A matching router pathname can still identify a different public mount.
  assert.deepEqual(
    resolveClientRedirect(location, { navigation: 'document', to: '/old' }),
    {
      navigation: 'document',
      href: '/old?tab=ios#old',
    },
  );
});

test('a document rule can capture the path after a fixed external origin', () => {
  const target = resolveClientRedirect(
    { pathname: '/old/page', search: '?tab=ios', hash: '#intro' },
    [
      {
        from: '^/old/(.*)$',
        to: 'https://archive.example/$1',
        navigation: 'document',
      },
    ],
  );
  assert.deepEqual(target, {
    navigation: 'document',
    href: 'https://archive.example/page?tab=ios#intro',
  });
});

test('only a host-declared HTTP(S) origin can receive a document navigation', () => {
  const location = { pathname: '/reader.example', search: '', hash: '' };
  for (const to of ['//$1/guide', 'https://$1/guide', 'javascript:noop']) {
    assert.equal(
      resolveClientRedirect(location, [
        { from: '^/(.+)$', navigation: 'document', to },
      ]),
      undefined,
    );
  }
  assert.equal(
    resolveClientRedirect(location, { to: 'https://docs.example/guide' }),
    undefined,
  );
});

test('legacy bookmarks keep the language, article state and captured subpath', () => {
  const suffix = { search: '?tab=ios', hash: '#readme' };
  for (const locale of ['', '/zh']) {
    for (const [old, current] of [
      ['/react/routing.html', '/react/routing/react-router'],
      ['/lynx-ui/components/button', '/ui/components/button'],
      ['/guide/start/tutorial-gallery.html', '/learn/gallery'],
      ['/guide/start/tutorial-product-detail', '/learn/product-detail'],
      ['/react/build-time-macros', '/api/react/Documents/Built-in_macros'],
      ['/animax/lynx/quick-start.html', '/animax/start/quick-start'],
      ['/animax/tutorial/basic-controls', '/animax/lynx/basic-controls'],
      ['/animax/tutorial/playback-timeline', '/animax/lynx/playback-timeline'],
      ['/animax/tutorial/runtime-events.mdx', '/animax/lynx/runtime-events'],
      ['/animax/dynamic-property', '/animax/lynx/dynamic-properties'],
      ['/animax/native/migrate-from-lottie', '/animax/migrate-from-lottie'],
      ['/animax/native/guide.html', '/animax/native/quick-start'],
      [
        '/lynxtron/api/@lynx-js/lynxtron/Variable.contextBridge.mdx',
        '/lynxtron/api/@lynx-js/lynxtron/context-bridge/Variable.contextBridge',
      ],
    ]) {
      assert.deepEqual(
        resolveClientRedirect(
          { pathname: locale + old, ...suffix },
          clientRedirects,
        ),
        {
          navigation: 'router',
          to: { pathname: locale + current, ...suffix },
        },
      );
      assert.equal(
        resolveClientRedirect(
          { pathname: locale + current, ...suffix },
          clientRedirects,
        ),
        undefined,
      );
    }
  }
  for (const pathname of [
    '/react/routingXhtml',
    '/react/routing.html/child',
    '/lynx-ui-kit',
  ]) {
    assert.equal(
      resolveClientRedirect({ pathname, ...suffix }, clientRedirects),
      undefined,
    );
  }
});
