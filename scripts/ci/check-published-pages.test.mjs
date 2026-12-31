import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkPublishedPages } from './check-published-pages.mjs';

const manifest = {
  siteUrl: 'https://example.org/',
  base: '/preview',
  routes: [
    {
      routePath: '/guide',
      relativePath: 'guide.md',
      lang: 'en',
      pageType: 'doc',
    },
    { routePath: '/', relativePath: 'index.md', lang: 'en', pageType: 'home' },
  ],
};
const scan = (dir) =>
  checkPublishedPages(manifest, dir, {
    allowlist: { '/ -> /guide#removed': 'Pending sync' },
  });

async function site(t, files = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'published-pages-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const write = async (name, content) => {
    const file = path.join(dir, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  };
  for (const [name, content] of Object.entries(files))
    await write(name, content);
  return { dir, write };
}

test('reads each page once and checks links across layouts and hidden files', async (t) => {
  const { dir } = await site(t, {
    'guide.md': '# Guide',
    'guide.html': `<main class="rspress-doc"><h1 id="guide">Guide</h1>
      <a href="/preview/#intro"></a><a href=".well-known/page.html#valid"></a>
      <a href=".well-known/page.html#missing"></a></main>`,
    'index.html': `<div id="intro"><a href="guide#guide"></a><a href="guide#removed"></a>
      <a href="index/#topics"></a><a href="index/index.html#intro"></a></div>`,
    'index/index.html': '<div id="topics"><a href="../#intro"></a></div>',
    '.well-known/page.html': '<a id="valid" href="../.extra.html#missing"></a>',
    '.extra.html': '<a href="guide#removed"></a>',
  });
  const reads = t.mock.method(fs, 'readFile');
  const { headings, anchors } = await scan(dir);
  assert.deepEqual(headings, { checked: 1, errors: [] });
  assert.deepEqual(anchors.allowed, ['/ -> /guide#removed (Pending sync)']);
  assert.deepEqual(anchors.errors, [
    'Missing internal anchor: / -> /index#intro',
    'Missing internal anchor: /.extra -> /guide#removed',
    'Missing internal anchor: /.well-known/page -> /.extra#missing',
    'Missing internal anchor: /guide -> /.well-known/page#missing',
  ]);
  const html = reads.mock.calls
    .map((c) => c.arguments[0])
    .filter((file) => file.endsWith('.html'));
  assert.equal(html.length, 5);
  assert.equal(new Set(html).size, 5);
});

test('reports both output paths when a copied page collides with a clean route', async (t) => {
  const { dir } = await site(t, {
    'guide.md': '# Guide',
    'guide.html':
      '<main class="rspress-doc"><h1>Guide</h1><a href="#gone"></a></main>',
    'guide/index.html': '',
  });
  const { headings, anchors } = await scan(dir);
  assert.deepEqual(headings.errors, []);
  assert.match(
    anchors.errors[0],
    /Duplicate generated HTML route \/guide: guide\.html and guide\/index\.html/,
  );
  assert.equal(anchors.warnings?.length ?? 0, 0);
});

test('blog pages on either mount advertise matching PNGs shipped in that build', async (t) => {
  const routes = [
    ...manifest.routes,
    {
      routePath: '/zh/blog/',
      pageType: 'custom',
      lang: 'zh',
      relativePath: 'zh/blog/index.mdx',
    },
  ];
  const { dir, write } = await site(t, {
    'guide.md': '# Guide',
    'guide.html': '<main class="rspress-doc"><h1>Guide</h1></main>',
  });
  const image = 'og/covers/zh/guide.png';
  const url = (base) => new URL(base + image, manifest.siteUrl).href;
  const tags = (og, twitter) =>
    `<meta property="og:image" content="${og}"><meta name="twitter:image" content="${twitter}">`;
  const errors = async (base) =>
    (await checkPublishedPages({ ...manifest, base, routes }, dir)).blogImages
      .errors;
  await write(image, Buffer.from('89504e470d0a1a0a', 'hex'));
  for (const base of ['/', '/preview/']) {
    await write('zh/blog/index.html', tags(url(base), url(base)));
    assert.deepEqual(await errors(base), []);
  }
  await write('zh/blog/index.html', '<title>Blog</title>');
  assert.match(
    (await errors('/preview/'))[0],
    /^\/zh\/blog\/: .*og:image.*twitter:image/,
  );
  await write('zh/blog/index.html', tags(url('/'), url('/')));
  assert.match((await errors('/preview/'))[0], /outside/);
  await write('zh/blog/index.html', tags(url('/preview/'), url('/')));
  assert.match((await errors('/preview/'))[0], /matching/);
  await write('zh/blog/index.html', tags(url('/preview/'), url('/preview/')));
  await write(image, '<!doctype html>404');
  assert.match((await errors('/preview/'))[0], /invalid PNG/);
  await fs.unlink(path.join(dir, image));
  assert.match((await errors('/preview/'))[0], /ENOENT/);
});

test('missing, empty or unreadable output cannot pass or mark exceptions stale', async (t) => {
  const { dir, write } = await site(t);
  async function incomplete(outDir, reason) {
    const { headings, anchors } = await scan(outDir);
    assert.match(headings.errors[0], /ENOENT/);
    assert.match(anchors.errors[0], reason);
    assert.equal(anchors.warnings?.length ?? 0, 0);
  }
  await incomplete(
    path.join(dir, 'missing'),
    /Incomplete anchor scan.*no HTML/i,
  );
  await incomplete(dir, /Incomplete anchor scan.*no HTML/i);
  await write('guide.html', '<main class="rspress-doc"><h1>Guide</h1></main>');
  await write('static.html', '');
  const readFile = fs.readFile;
  t.mock.method(fs, 'readFile', (file, ...args) => {
    if (file === path.join(dir, 'static.html')) throw new Error('read failed');
    return readFile(file, ...args);
  });
  await incomplete(dir, /static\.html: read failed/);
});

test('checks heading text and links in deeply nested HTML', async (t) => {
  const { dir } = await site(t, {
    'guide.md': '# Title',
    'guide.html':
      '<main class="rspress-doc"><h1 id="title">' +
      '<span>'.repeat(12000) +
      'Title<a href="#title"></a><a href="#missing"></a>' +
      '</span>'.repeat(12000) +
      '</h1></main>',
  });
  const { headings, anchors } = await scan(dir);
  assert.deepEqual(headings.errors, []);
  assert.deepEqual(anchors.errors, [
    'Missing internal anchor: /guide -> /guide#missing',
  ]);
});

test('one scan writes independently failing heading and anchor reports', async (t) => {
  const { dir, write } = await site(t, {
    'pages.json': JSON.stringify(manifest),
    'guide.html':
      '<main class="rspress-doc"><h1>Guide</h1><a href="#gone">Link</a></main>',
    'guide.md': 'No heading',
  });
  function run(script, expected, ...args) {
    const file = path.join(import.meta.dirname, script + '.mjs');
    const result = spawnSync(process.execPath, [file, ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.equal(result.status, expected, result.stderr);
    return result.stderr;
  }
  function checkStatus(h1, links) {
    run('check-published-pages', 0, 'pages.json', '.', '--results', 'results');
    return {
      headings: run('report-page-check', h1, 'results/headings.json'),
      anchors: run('report-page-check', links, 'results/anchors.json'),
    };
  }
  const { headings, anchors } = checkStatus(1, 1);
  assert.match(headings, /expected one nonempty page H1/);
  assert.doesNotMatch(headings, /Missing internal anchor/);
  assert.match(anchors, /Missing internal anchor: \/guide -> \/guide#gone/);
  assert.doesNotMatch(anchors, /expected one nonempty page H1/);
  await write('guide.md', '# Guide');
  checkStatus(0, 1);
  await write('guide.html', '<div id="gone"></div>');
  checkStatus(1, 0);
});
