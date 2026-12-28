import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blogRouteKind,
  legacyBlogHref,
  resolveBlogRouting,
} from '../../src/lib/blog-routing';
import {
  resolveSiteRouting,
  type SiteRoutingMetadata,
} from '../../src/lib/versioning';

const versions = [
  { version_number: 'next', type: 'developing', docs_link: '/next/' },
  { version_number: '4.3', type: 'latest', docs_link: '/' },
  { version_number: '4.2', docs_link: '/4.2' },
  { version_number: '3.2' },
] as const satisfies SiteRoutingMetadata['versions'];

test('site identity and blog destination follow the selected homes', () => {
  for (const [current, home, role, prefix, cross] of [
    ['next', '/next/', 'development', '/next', false],
    ['4.3', '/', 'stable', '', true],
    ['4.2', '/4.2', 'archive', '/4.2', true],
  ] as const) {
    assert.deepEqual(
      resolveSiteRouting({ current_version: current, versions }),
      {
        SITE_BASE: home,
        SITE_ROLE: role,
        SITE_BASE_PREFIX: prefix,
        BLOG_BASE: '/next',
        BLOG_IS_CROSS_VERSION: cross,
      },
    );
  }
  const mainline = resolveSiteRouting({
    current_version: 'next',
    versions: [{ ...versions[0], docs_link: '/' }],
  });
  assert.deepEqual(mainline, {
    SITE_BASE: '/',
    SITE_ROLE: 'mainline',
    SITE_BASE_PREFIX: '',
    BLOG_BASE: '',
    BLOG_IS_CROSS_VERSION: false,
  });
});

test('a host can move blog links and feeds together without changing identity', () => {
  const host = { current_version: '4.3', versions };
  const original = resolveSiteRouting(host);
  const rootBlog = {
    ...original,
    BLOG_HOME_EXPLICIT: true,
    BLOG_BASE: '',
    BLOG_IS_CROSS_VERSION: false,
  };
  // A host may pass its wider options object. Derived fields still come from metadata.
  const hostOptions = {
    blogHome: '/',
    BLOG_IS_CROSS_VERSION: true,
    SITE_ROLE: 'archive',
  };
  assert.deepEqual(resolveSiteRouting(host, hostOptions), rootBlog);
  const withoutDeveloping = { ...host, versions: [versions[1]] };
  assert.deepEqual(
    resolveSiteRouting(withoutDeveloping, { blogHome: '/' }),
    rootBlog,
  );
  assert.deepEqual(
    resolveSiteRouting(withoutDeveloping, { blogHome: '/news/' }),
    {
      ...original,
      BLOG_HOME_EXPLICIT: true,
      BLOG_BASE: '/news',
      BLOG_IS_CROSS_VERSION: true,
    },
  );
  assert.throws(() => resolveSiteRouting(withoutDeveloping), /developing/);
  assert.throws(
    () =>
      resolveSiteRouting(
        { ...host, current_version: 'unknown' },
        { blogHome: '/' },
      ),
    /current version unknown/,
  );
  assert.throws(
    () => resolveSiteRouting({ ...host, current_version: '' }),
    /current_version/,
  );
});

test('rejects malformed selected paths from metadata or an override', () => {
  for (const path of [
    undefined,
    '',
    'next',
    'https://example.org',
    '//other',
    '/next?q',
    '/next#part',
    '/\\other',
    '/next//',
    '/next/../',
    '/%2e%2E/next',
    '/next\u0000',
  ]) {
    const bad = { version_number: 'test', docs_link: path };
    assert.throws(
      () =>
        resolveSiteRouting({
          current_version: 'test',
          versions: [...versions, bad],
        }),
      /docs_link for current version test/,
    );
    const host = {
      current_version: '4.3',
      versions: [versions[1], { ...bad, type: 'developing' }],
    };
    assert.throws(
      () => resolveSiteRouting(host),
      /docs_link for the developing version/,
    );
    if (path !== undefined)
      assert.throws(
        () => resolveSiteRouting(host, { blogHome: path }),
        /blogHome/,
      );
  }
});

test('blog destinations compare the configured home with the actual mount', () => {
  const mainline = {
    current_version: 'next',
    versions: [{ ...versions[0], docs_link: '/' }],
  };
  const archive = { current_version: '4.2', versions };
  const stable = { current_version: '4.3', versions };
  const development = { current_version: 'next', versions };
  for (const [site, mount, blogHome, entry, posts] of [
    [mainline, '/', undefined, '', ''],
    [mainline, '/next/', undefined, '/next', '/next'],
    [mainline, '/next/', '/', '', '/next'],
    [mainline, '/next/', '/next/', '/next', '/next'],
    [mainline, '/other/', '/news/', '/news', '/other'],
    [stable, '/', undefined, '/next', '/next'],
    [archive, '/4.2/', undefined, '/next', '/next'],
    [archive, '/4.2/', '/', '', ''],
    [development, '/next/', undefined, '/next', '/next'],
  ] as const) {
    const routing = resolveSiteRouting(site, { blogHome });
    assert.deepEqual(resolveBlogRouting(routing, mount), {
      entry: { prefix: entry, remote: entry + '/' !== mount },
      posts: { prefix: posts, remote: posts + '/' !== mount },
    });
  }
});

test('only localized blog routes select an index or a post', () => {
  for (const prefix of ['', '/zh']) {
    for (const suffix of ['', '/', '/index', '/index.html?ref=x#top']) {
      assert.equal(blogRouteKind(prefix + '/blog' + suffix), 'index');
    }
    assert.equal(
      blogRouteKind(prefix + '/blog/announcements/new?x=1#intro'),
      'post',
    );
    for (const path of [
      '/blogger',
      '/guide/blog/new',
      '/next/blog/new',
      '/guide?to=/blog/',
    ]) {
      assert.equal(blogRouteKind(prefix + path), undefined);
    }
  }
});

test('legacy blog links only apply the destination to unmounted paths', () => {
  assert.equal(legacyBlogHref('/next', 'zh/blog/post'), '/next/zh/blog/post');
  assert.equal(legacyBlogHref('/next', '/next/blog/post'), '/next/blog/post');
  assert.equal(legacyBlogHref('', '/4.2/blog/post'), '/4.2/blog/post');
  const external = 'https://example.org/blog/post';
  assert.equal(legacyBlogHref('/next', external), external);
});
