import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url));
const run = promisify(execFile);

async function write(site, file, body) {
  const target = path.join(site, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body);
}

async function build(site, base, external) {
  await mkdir(site, { recursive: true });
  await symlink(
    path.join(root, 'node_modules'),
    path.join(site, 'node_modules'),
    'junction',
  );
  for (const [lang, heading] of [
    ['en', 'English router article'],
    ['zh', '中文路由文章'],
  ]) {
    await write(site, `docs/${lang}/index.mdx`, '# Home');
    await write(
      site,
      `docs/${lang}/react/routing/react-router.mdx`,
      '# ' + heading,
    );
  }
  await write(site, 'docs/zh/ui/index.mdx', '# UI 首页');
  let components = 'site.globalUIComponents';
  if (external) {
    await mkdir(path.join(site, 'host'));
    await symlink(
      path.join(root, 'theme'),
      path.join(site, 'host/oss'),
      'junction',
    );
    await copyFile(
      new URL('./fixtures/client-redirect/HostRedirect.tsx', import.meta.url),
      path.join(site, 'host/HostRedirect.tsx'),
    );
    await write(
      site,
      'host/bookmarks.json',
      JSON.stringify({ '/api/old': external + '/docs/Article.html#member' }),
    );
    components = JSON.stringify([
      [
        path.join(site, 'host/HostRedirect.tsx'),
        {
          redirects: [
            {
              from: '^(/zh)?/retired$',
              navigation: 'document',
              to: '/4.1$1/archive.html',
            },
          ],
        },
      ],
    ]);
  }
  // Keep the real global component registration for the OSS cases. Registering
  // it here by name would leave CI green if the website stopped installing it.
  await write(
    site,
    'rspress.config.mts',
    `
    import site from ${JSON.stringify(path.join(root, 'rspress.config.ts'))};
    export default {
      root: 'docs', lang: 'en', base: ${JSON.stringify(base)}, llms: false,
      route: { cleanUrls: true }, builderConfig: site.builderConfig,
      themeConfig: { locales: [{ lang: 'en', label: 'English' }, { lang: 'zh', label: 'Chinese' }] },
      globalUIComponents: ${components},
    };`,
  );
  await run(
    process.execPath,
    [path.join(root, 'node_modules/@rspress/core/bin/rspress.js'), 'build'],
    { cwd: site, timeout: 110_000 },
  );
  return path.join(site, 'doc_build');
}

// A static host: serve independent documents and let Rspress's 404 shell
// handle unknown bookmarks at their original URL (no server redirects).
async function serve(t, mounts) {
  const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
  };
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    for (const [base, dir] of mounts) {
      if (!pathname.startsWith(base)) continue;
      const relative = pathname.slice(base.length);
      for (const file of [
        relative,
        relative + '.html',
        path.join(relative, 'index.html'),
        '404.html',
      ]) {
        try {
          const data = await readFile(path.join(dir, file));
          res.writeHead(file === '404.html' ? 404 : 200, {
            'Content-Type':
              mime[path.extname(file)] || 'application/octet-stream',
          });
          res.end(data);
          return;
        } catch (err) {
          if (
            err.code !== 'ENOENT' &&
            err.code !== 'EISDIR' &&
            err.code !== 'ENOTDIR'
          )
            throw err;
        }
      }
      break;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('registered client redirects navigate inside a mount or load the selected document', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'client-redirects-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const externalDir = path.join(tmp, 'external');
  const archiveDir = path.join(tmp, 'archive');
  await write(externalDir, 'Article.html', '<h1>External API article</h1>');
  await write(archiveDir, 'zh/archive.html', '<h1>Archive 4.1</h1>');
  const external = await serve(t, [['/docs/', externalDir]]);
  const mounts = [];
  for (const [name, base] of [
    ['preview', '/next/'],
    ['root', '/'],
  ]) {
    mounts.push([base, await build(path.join(tmp, name), base)]);
  }
  const oss = await serve(t, mounts);
  const host = await serve(t, [
    ['/4.1/', archiveDir],
    ['/next/', await build(path.join(tmp, 'consumer'), '/next/', external)],
  ]);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  async function check(old, final, heading, documents) {
    const context = await browser.newContext({ locale: 'en-US' });
    try {
      const page = await context.newPage();
      const requests = [];
      page.on('request', (req) => {
        if (req.isNavigationRequest() && req.frame() === page.mainFrame())
          requests.push(req.url().split('#')[0]);
      });
      await page.goto(old, { waitUntil: 'commit' });
      await page.waitForURL(final);
      await page.getByRole('heading', { level: 1, name: heading }).waitFor();
      assert.deepEqual(
        requests,
        documents.map((url) => url.split('#')[0]),
      );
    } finally {
      await context.close();
    }
  }
  for (const base of ['', '/next']) {
    const from = oss + base + '/zh/react/routing.html?tab=ios#readme';
    await check(
      from,
      oss + base + '/zh/react/routing/react-router?tab=ios#readme',
      '中文路由文章',
      [from],
    );
  }
  // The prefix rule alone produces /zh/ui/index.html. The registered
  // directory page supplies its canonical pathname before the router navigates.
  const oldIndex = oss + '/next/zh/lynx-ui/index.html?tab=ios#intro';
  await check(oldIndex, oss + '/next/zh/ui/?tab=ios#intro', 'UI 首页', [
    oldIndex,
  ]);
  for (const [from, to, title] of [
    [
      host + '/next/zh/retired?tab=ios#readme',
      host + '/4.1/zh/archive.html?tab=ios#readme',
      'Archive 4.1',
    ],
    [
      host + '/next/api/old?tab=ios#old',
      external + '/docs/Article.html?tab=ios#member',
      'External API article',
    ],
  ])
    await check(from, to, title, [from, to]);
});
