import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import {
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
import { createRsbuild } from '@rsbuild/core';
import { parse } from 'parse5';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Record the public hook's value independently of what Layout and OgHead do with it.
const routeProbe = `import { Head, useLocation } from '@rspress/core/runtime';
import { useEffect } from 'react';

export function RouteProbe() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.documentElement.dataset.hydratedPaths =
      JSON.stringify([window.location.pathname, pathname]);
  }, [pathname]);
  return <Head><htmlAttrs data-rendered-pathname={pathname} /></Head>;
}

<RouteProbe />
`;

function htmlElement(source) {
  return parse(source).childNodes.find((node) => node.tagName === 'html');
}

test('mount-relative routes in rendered theme HTML', async (t) => {
  const site = await mkdtemp(path.join(tmpdir(), 'theme-route-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  await symlink(
    path.join(root, 'node_modules'),
    path.join(site, 'node_modules'),
    'junction',
  );
  await symlink(path.join(root, 'i18n.json'), path.join(site, 'i18n.json'));
  const pages = [
    ['en/api/status', true],
    ['zh/api/status', true],
    ['en/guide/article', false],
    ['en/next/api/status', false],
  ];
  for (const [page] of pages) {
    const file = path.join(site, 'docs', page + '.mdx');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(
      file,
      page === 'zh/api/status' ? routeProbe : '# Fixture page\n',
    );
  }

  // The canonical home is host-owned and may differ from the Rspress mount.
  await writeFile(
    path.join(site, 'og-config.ts'),
    `
export * from ${JSON.stringify(path.join(root, 'shared-og-config.ts'))};
export const OG_BASE = '/published';
`,
  );
  await writeFile(
    path.join(site, 'rspress.config.mts'),
    `import site from ${JSON.stringify(path.join(root, 'rspress.config.ts'))};
  export default {
    root: 'docs', base: '/next/', lang: 'en', llms: false, route: { cleanUrls: true, localeRedirect: 'never' },
    themeDir: ${JSON.stringify(path.join(root, 'theme'))},
    themeConfig: { locales: [{ lang: 'en', label: 'English' }, { lang: 'zh', label: 'Chinese' }] },
    builderConfig: { ...site.builderConfig, resolve: { ...site.builderConfig.resolve, alias: {
      ...site.builderConfig.resolve.alias, '@og-config$': ${JSON.stringify(path.join(site, 'og-config.ts'))}
    } } }
  };`,
  );
  execFileSync(
    process.execPath,
    [path.join(root, 'node_modules/@rspress/core/bin/rspress.js'), 'build'],
    { cwd: site },
  );
  async function renderedHtml(page) {
    const file = path.join(
      site,
      'doc_build',
      page.replace(/^en\//, '') + '.html',
    );
    return htmlElement(await readFile(file, 'utf8'));
  }
  await t.test(
    'useLocation exposes the localized route without the mount during SSG',
    async () => {
      const { attrs } = await renderedHtml('zh/api/status');
      assert.equal(
        attrs.find(({ name }) => name === 'data-rendered-pathname')?.value,
        '/zh/api/status',
      );
    },
  );
  await t.test(
    'useLocation excludes the mount in the hydrated browser',
    {
      skip:
        !process.env.CHROME_BIN &&
        'Set CHROME_BIN to run the browser check (required in CI)',
    },
    async (t) => {
      const rsbuild = await createRsbuild({
        cwd: site,
        rsbuildConfig: {
          server: {
            base: '/next',
            host: '127.0.0.1',
            port: 0,
            printUrls: false,
          },
          output: { distPath: { root: 'doc_build' } },
        },
      });
      const { server, port } = await rsbuild.preview({ getPortSilently: true });
      t.after(() => server.close());
      const publicPath = '/next/zh/api/status';
      const { stdout } = await promisify(execFile)(
        process.env.CHROME_BIN,
        [
          '--headless',
          '--dump-dom',
          '--virtual-time-budget=3000',
          '--no-first-run',
          '--disable-background-networking',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
          `--user-data-dir=${path.join(site, 'chrome-profile')}`,
          `http://127.0.0.1:${port}${publicPath}`,
        ],
        { timeout: 30_000 },
      );
      const report = htmlElement(stdout).attrs.find(
        ({ name }) => name === 'data-hydrated-paths',
      );
      assert.ok(report, 'The route probe must run after hydration');
      assert.deepEqual(JSON.parse(report.value), [
        publicPath,
        '/zh/api/status',
      ]);
    },
  );
  await t.test(
    'only the localized API Status pages lock root scrolling',
    async () => {
      for (const [page, locked] of pages) {
        const html = await renderedHtml(page);
        assert.equal(
          html.attrs.some(({ name }) => name === 'data-scroll-locked'),
          locked,
          page,
        );
      }
    },
  );
  await t.test(
    'a canonical URL retains a route segment that matches the build mount',
    async () => {
      const document = await renderedHtml('en/next/api/status');
      const head = document.childNodes.find((node) => node.tagName === 'head');
      const urls = head.childNodes.flatMap(({ tagName, attrs = [] }) => {
        const attr = Object.fromEntries(
          attrs.map(({ name, value }) => [name, value]),
        );
        if (tagName === 'link' && attr.rel === 'canonical')
          return [['canonical', new URL(attr.href).pathname]];
        if (tagName === 'meta' && attr.property === 'og:url')
          return [['og:url', new URL(attr.content).pathname]];
        return [];
      });
      assert.deepEqual(Object.fromEntries(urls), {
        canonical: '/published/next/api/status',
        'og:url': '/published/next/api/status',
      });
    },
  );
});
