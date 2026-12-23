import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkPublishedPages } from './check-published-pages.mjs';

test('checks both outputs of real routes and reports all failures', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'page-headings-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const routes = [];
  async function page(routePath, stem, html, md, pageType = 'doc') {
    routes.push({
      routePath,
      relativePath: `zh/${stem}.mdx`,
      lang: 'zh',
      pageType,
    });
    await mkdir(path.dirname(path.join(dir, stem)), { recursive: true });
    await writeFile(path.join(dir, `${stem}.html`), html);
    if (md !== undefined) await writeFile(path.join(dir, `${stem}.md`), md);
  }
  await page(
    '/zh/',
    'zh/index',
    '<div class="rspress-doc"><p>SDK 3.8</p><h1><code>标题</code></h1><pre>&lt;h1&gt;</pre><template><h1>inert</h1></template></div>',
    'SDK 3.8\n\n标题\n====\n\n```\n# Example\n```\n<!-- <h1>example</h1> -->',
  );
  // Scope is determined by layout, not pathname, HTML shape or H1 count.
  for (const layout of ['home', 'custom', '404', 'blank']) {
    await page(
      `/guides/${layout}`,
      `guides/${layout}`,
      '<div class="rspress-doc"><h1></h1><h1>Custom</h1></div>',
      undefined,
      layout,
    );
  }
  for (const prefix of ['', '/zh']) {
    const route = `${prefix}/guide/spec`;
    await page(
      route,
      route.slice(1),
      '<iframe src="/living-spec/index.html"></iframe>',
      '[Spec](/living-spec/index.html)',
      'doc-wide',
    );
    for (const placeholder of [
      '/guide/interaction/storage',
      '/ui/faqs',
      '/ui/troubleshooting',
    ]) {
      const route = `${prefix}${placeholder}`;
      await page(route, route.slice(1), '<main></main>', '');
    }
  }
  await writeFile(
    path.join(dir, 'static-example.html'),
    '<p>No heading needed</p>',
  );
  assert.deepEqual(
    (await checkPublishedPages({ routes }, dir, { headingsOnly: true }))
      .headings,
    {
      errors: [],
      checked: 9,
    },
  );

  await page(
    '/overview',
    'overview',
    '<h1 id="same">Title</h1><h1 id="same">Title</h1>',
    '#\n\n# Imported',
  );
  await page(
    '/empty',
    'empty',
    '<h1><a aria-hidden="true">#</a></h1>',
    '# <!-- empty -->',
  );
  await page(
    '/chrome',
    'chrome',
    '<nav><h1>Site</h1></nav><main class="rspress-doc"></main>',
    '> # Quoted',
  );
  await page(
    '/hidden',
    'hidden',
    '<div hidden><h1>Hidden</h1></div>',
    '# Visible\n\n<h1>Extra</h1>',
  );
  await page('/missing', 'missing', '<main></main>', undefined);
  await writeFile(path.join(dir, 'guide/spec.md'), '# One\n\n# Two');
  await rm(path.join(dir, 'guide/spec.html'));
  await writeFile(path.join(dir, 'zh/guide/spec.html'), '<h1></h1>');
  await writeFile(path.join(dir, 'ui/faqs.md'), '#\n');
  await page('/ui/new-doc', 'ui/new-doc', '<main></main>', '');
  await page(
    '/guide/other',
    'guide/other',
    '<iframe src="/living-spec/index.html"></iframe>',
    '',
    'doc-wide',
  );
  const { errors } = (
    await checkPublishedPages({ routes }, dir, { headingsOnly: true })
  ).headings;
  assert.equal(errors.length, 18, errors.join('\n'));
  assert.match(errors.join('\n'), /guide\/spec\.html: ENOENT/);
  assert.match(errors.join('\n'), /guide\/spec\.md: .*found 2/);
  assert.match(errors.join('\n'), /zh\/guide\/spec\.html: .*found 1: ""/);
  assert.match(errors.join('\n'), /ui\/faqs\.md: .*found 1: ""/);
  assert.match(errors.join('\n'), /ui\/new-doc\.html: .*found 0/);
  assert.match(errors.join('\n'), /guide\/other\.html: .*found 0/);
  assert.match(
    errors.join('\n'),
    /overview\.html: .*found 2: "Title" \(#same\)/,
  );
  assert.match(errors.join('\n'), /overview\.md: .*found 2: "", "Imported"/);
  assert.match(errors.join('\n'), /hidden\.md: .*found 2/);
  assert.match(errors.join('\n'), /missing\.md: ENOENT/);
});
