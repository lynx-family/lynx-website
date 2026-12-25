import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'parse5';
import { InternalAnchors } from './internal-anchors.mts';

function inventory(files: Record<string, string>, base = '/next/') {
  const index = new InternalAnchors();
  for (const [pagePath, html] of Object.entries(files)) {
    index.add(parse(html), { siteUrl: 'https://example.org/', base, pagePath });
  }
  return index;
}

function expectMissing(
  files: Record<string, string>,
  expected: string[],
  base?: string,
) {
  assert.deepEqual(
    inventory(files, base).check().errors,
    expected.map((link) => `Missing internal anchor: ${link}`),
  );
}

test('stale exceptions warn without masking new missing anchors', () => {
  const link = '/api -> /api#old';
  const check = (html: string) =>
    inventory({ 'api.html': html }).check({ [link]: 'Pending sync' });
  const old = '<a href="#old"></a>';
  const stale = [
    `scripts/ci/internal-anchor-allowlist.json: remove stale entry "${link}"`,
  ];
  assert.deepEqual(check(old), {
    allowed: [`${link} (Pending sync)`],
    warnings: [],
    errors: [],
  });
  for (const html of ['', old + '<div id="old"></div>']) {
    assert.deepEqual(check(html), { allowed: [], warnings: stale, errors: [] });
  }
  assert.deepEqual(check('<a href="#new"></a>'), {
    allowed: [],
    warnings: stale,
    errors: ['Missing internal anchor: /api -> /api#new'],
  });
});

test('clean and explicit HTML links share targets regardless of build order', () => {
  const files = {
    'zh/start.html': `<h1 id="ok">Start</h1>
      <a href="#local"></a>
      <a href="api.html?q=1#Missing"></a>
      <a href="/next/zh/api/#Missing"></a>
      <a href="https://example.org/next/zh/api/index.html#other"></a>`,
    'zh/api/index.html': '<h2 id="missing"></h2>',
    'index.html': `<a href="zh/start.html#ok"></a><a href="zh/start.html#broken"></a>
      <a href="zh/start#broken"></a>
      <a href="zh/api/index.html#missing"></a><a href="zh/api#Missing"></a>`,
  };
  const expected = [
    '/ -> /zh/api#Missing',
    '/ -> /zh/start#broken',
    '/zh/start -> /zh/api#Missing',
    '/zh/start -> /zh/api#other',
    '/zh/start -> /zh/start#local',
  ];
  expectMissing(files, expected);
  expectMissing(Object.fromEntries(Object.entries(files).reverse()), expected);
});

test('matches nested headings, component IDs, named anchors and encoded fragments', () => {
  expectMissing(
    {
      'guide/index.html': `
      <section><ol><li><h3 id="步骤"></h3></li></ol></section>
      <a href="#%E6%AD%A5%E9%AA%A4"></a>
      <a href="../api/%E7%B1%BB#foo%26bar"></a>
      <area href="/api/类#old">
      <a href="#%25"></a><span id="%"></span>
      <a href="#步骤:~:text=test"></a>
      <a href="#%ZZ"></a>`,
      'api/类.html': '<div id="foo&amp;bar"></div><a name="old"></a>',
    },
    ['/guide -> /guide#%ZZ'],
    '/',
  );
});

test('SVG links prefer href over XLink and target IDs but not SVG names', () => {
  expectMissing(
    {
      'index.html': `<svg id="ok">
      <a name="svg" id="icon" href="#svg"></a>
      <a xlink:href="#ok" href="#first"></a>
      <a href="#second" xlink:href="#ok"></a>
      <a xlink:href="#fallback"></a>
      <a xlink:href="#ignored" href=""></a>
    </svg><a href="#icon"></a><a name="html" href="#html"></a>`,
    },
    ['/ -> /#fallback', '/ -> /#first', '/ -> /#second', '/ -> /#svg'],
  );
});

test('decodes links once and treats output filenames as literal text', () => {
  const files = {
    'index.html':
      '<a href="/next/guide/100%#gone"></a><a href="a%20b%#missing"></a>',
    'guide/100%.html': '',
    'a b%.html': '',
    'rate%20table.html': '<a href="#gone"></a><a href="rate%20table#ok"></a>',
    'rate table.html': '<div id="ok"></div><div id="gone"></div>',
    'static%20files/a#b?.html': '<a href="#gone"></a>',
  };
  expectMissing(files, [
    '/ -> /a b%#missing',
    '/ -> /guide/100%#gone',
    '/rate%20table -> /rate%20table#gone',
    '/static%20files/a#b? -> /static%20files/a#b?#gone',
  ]);
});

test('checks links inside a literal percent deployment base only', () => {
  const files = {
    'index.html': `<a href="#local"></a>
      <a href="/100%/other#missing"></a>
      <a href="/100%25/other#encoded"></a>
      <a href="/100%-other/other#outside"></a>`,
    'other.html': '',
  };
  expectMissing(
    files,
    ['/ -> /#local', '/ -> /other#encoded', '/ -> /other#missing'],
    '/100%',
  );
});

test('only checks navigable fragments on pages in this deployment', () => {
  expectMissing(
    {
      'page.html': `
      <a href="//other.example/next/page#missing"></a>
      <a href="/next-other/page#missing"></a>
      <a href="/3.9/page#missing"></a>
      <a href="/next/asset.svg#symbol"></a>
      <a href="#"></a><a href="#TOP"></a><a href="#:~:text=test"></a>
      <script>const html = '<a href="#example"></a>'</script>
      <template><div id="hidden"></div></template>
      <a href="#hidden"></a>`,
      '3.9/page.html': '',
      '-other/page.html': '',
    },
    ['/page -> /page#hidden'],
  );
});

test('checks both Living Spec viewers against the embedded document without trusting arbitrary iframes', () => {
  const viewer = '<iframe src="/next/living-spec/index.html?ts=1"></iframe>';
  const files = {
    'index.html': `
      <a href="/next/guide/spec#layout"></a>
      <a href="/next/zh/guide/spec.html#layout"></a>
      <a href="/next/zh/guide/spec#removed"></a>
      <a href="/next/other#layout"></a>`,
    'guide/spec.html': viewer,
    'zh/guide/spec.html': viewer,
    'other.html': viewer,
    'living-spec/index.html': '<dfn id="layout"></dfn>',
  };
  expectMissing(files, ['/ -> /other#layout', '/ -> /zh/guide/spec#removed']);
  expectMissing(
    {
      ...files,
      'guide/spec.html': '<iframe src="/next/other"></iframe>',
    },
    [
      '/ -> /guide/spec#layout',
      '/ -> /other#layout',
      '/ -> /zh/guide/spec#removed',
    ],
  );
});

test('matches literal fragments and tolerates malformed escapes without decoding twice', () => {
  expectMissing(
    {
      'index.html': `
      <a href="#a%20b"></a><span id="a%20b"></span>
      <a href="#%E6%AD%A5%ZZ"></a><span id="步%ZZ"></span>
      <a href="#x+y%20z"></a><span id="x+y z"></span>
      <a href="#%2521"></a><span id="!"></span>
      <a href="/next/guide/spec#raw%20id"></a>`,
      'guide/spec.html': '<iframe src="/next/living-spec/index.html"></iframe>',
      'living-spec/index.html': '<dfn id="raw%20id"></dfn>',
    },
    ['/ -> /#%21'],
  );
});

test('resolves relative links against the first document base before checking deployment scope', () => {
  const files = {
    'guide/index.html':
      '<base href="/examples/"><base href="/guide/"><a href="result#one"></a>',
    'examples/result.html': '<div id="one"></div>',
    'guide/result.html': '',
    'other/result.html': '',
  };
  expectMissing(files, [], '/');
  files['guide/result.html'] = files['examples/result.html'];
  files['examples/result.html'] = '';
  expectMissing(files, ['/guide -> /examples/result#one'], '/');
  files['guide/index.html'] =
    '<base href="../examples/"><a href="result#one"></a>';
  expectMissing(files, ['/guide -> /examples/result#one']);
  files['guide/index.html'] = '<base href="/other/"><a href="result#one"></a>';
  expectMissing(files, []);
});

test('checks relative anchors against the page when the base is not HTTP(S)', () => {
  const page = (href: string) => ({
    'guide.html': `<base href="${href}"><a href="api#missing"></a>`,
    'api.html': '',
  });
  for (const href of ['VbScript:ignored', 'javascript:void(0)', 'data:,text'])
    expectMissing(page(href), ['/guide -> /api#missing']);
  for (const href of ['https://other.example/', 'http://other.example/'])
    expectMissing(page(href), []);
});
