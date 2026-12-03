import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parse } from 'parse5';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const websiteRoot = path.resolve(packageRoot, '../..');

function textContent(node) {
  if (node.nodeName === '#text') return node.value;
  return (node.childNodes ?? []).map(textContent).join('');
}

test(
  'Current and retained sources keep bindings and navigation across HTML and Markdown builds',
  { timeout: 240_000 },
  async (t) => {
    const fixture = await mkdtemp(path.join(os.tmpdir(), 'snapshot-build-'));
    let completed = false;
    t.after(async () => {
      if (completed) await rm(fixture, { recursive: true, force: true });
      else console.error(`Retained build fixture and logs: ${fixture}`);
    });
    // Give each build its own Rspress runtime directory; only dependencies are shared.
    await mkdir(path.join(fixture, 'node_modules'));
    for (const name of ['@rspress', '@rsbuild', 'react', 'react-dom']) {
      await symlink(
        path.join(websiteRoot, 'node_modules', name),
        path.join(fixture, 'node_modules', name),
        'junction',
      );
    }
    const write = async (file, content) => {
      const target = path.join(fixture, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    };
    const codePlugin = path.join(packageRoot, 'src/rsbuild.mjs');
    const snapshots = path.join(packageRoot, 'src/snapshots.mjs');
    const components = path.join(
      websiteRoot,
      'src/components/version-resolver/website-components.ts',
    );
    await write(
      'rspress.config.mts',
      `
import { defineConfig } from '@rspress/core';
import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginVersionBindings } from ${JSON.stringify(codePlugin)};
import { loadScopedSnapshot } from ${JSON.stringify(snapshots)};
const snapshot = loadScopedSnapshot(${JSON.stringify(path.join(fixture, 'snapshot.json'))});
export default defineConfig({
  root: 'docs',
  outDir: 'build',
  title: 'Scoped snapshot fixture',
  base: '/test/',
  llms: true,
  route: { cleanUrls: true, exclude: ['fragments/**'] },
  plugins: [{ name: 'retained-content', addPages: () => [...snapshot.pages] }],
  themeConfig: {
    sidebar: { '/history/': [
      { text: 'Historical setup', link: '/history/setup' },
      { text: 'Historical connection', link: '/history/connect' },
    ] },
  },
  builderConfig: {
    plugins: [pluginSass(), pluginVersionBindings({
      versionFile: ${JSON.stringify(path.join(fixture, 'docs/bindings.json'))},
      contexts: [snapshot.context],
    })],
    performance: { buildCache: false, printFileSize: false },
  },
});
`,
    );
    await write(
      'snapshot.json',
      JSON.stringify({
        scope: 'native-setup',
        snapshot: 'legacy',
        appliesTo: { lynx: 'fixture only; no native compatibility claim' },
        content: './retained',
        bindings: './retained/bindings.json',
        entries: {
          '/history/setup': 'setup.mdx',
          '/history/connect': 'connect.mdx',
        },
        sharedRoutes: ['/reference'],
      }),
    );
    const bindings = (version) =>
      JSON.stringify({
        LYNX_VERSION: version,
        PRIMJS_VERSION: `${version}-js`,
      });
    await write('docs/bindings.json', bindings('9.0.0'));
    await write('retained/bindings.json', bindings('3.0.0'));
    // Same authored fragment, retained as distinct module sources. Both import
    // the same evolving component implementation with their own binding data.
    const fragment = [
      `import { createWebsiteVersionComponents } from ${JSON.stringify(components)};`,
      'import bindings from "../bindings.json";',
      'export const { VersionLink, VersionQRCode } = createWebsiteVersionComponents(bindings);',
      '',
      '```text',
      'fragment={versionJson.PRIMJS_VERSION}',
      '```',
      '',
      '<VersionLink resource="lynx.releases.tag" />',
      '',
      '<VersionQRCode resource="lynx.releases.download" params={{ asset: "example.apk" }} label="Install example" />',
      '',
    ].join('\n');
    for (const directory of ['docs', 'retained']) {
      await write(`${directory}/fragments/native.mdx`, fragment);
      await write(
        `${directory}/setup.mdx`,
        [
          '---',
          'title: Setup',
          'description: Scoped source and binding fixture.',
          '---',
          'import Native from "./fragments/native.mdx";',
          '',
          '# Setup',
          '',
          '`sdk={versionJson.LYNX_VERSION}`',
          '',
          '<Native />',
          '',
          directory === 'retained'
            ? '[Next](/history/connect)\n\n[Reference](/reference)'
            : '[Reference](/reference)',
          '',
        ].join('\n'),
      );
    }
    await write(
      'retained/connect.mdx',
      '---\ntitle: Connect\ndescription: Retained connection.\n---\n# Connect\n\n[Back](/history/setup)\n',
    );
    await write('docs/reference.md', '# Shared reference\n');
    const build = async (iteration) => {
      const result = spawnSync(
        process.execPath,
        [
          path.join(packageRoot, 'node_modules/@rspress/core/bin/rspress.js'),
          'build',
        ],
        {
          cwd: fixture,
          encoding: 'utf8',
          timeout: 110_000,
          maxBuffer: 10 * 1024 * 1024,
          env: {
            ...process.env,
            NODE_ENV: 'production',
            RSPRESS_SSG_WORKER_THREAD_COUNT: '1',
          },
        },
      );
      await write(
        `build-${iteration}.log`,
        `${result.stdout ?? ''}\n${result.stderr ?? ''}`,
      );
      assert.equal(
        result.status,
        0,
        `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`,
      );
    };
    const verify = async (currentVersion, currentPage) => {
      for (const [page, version, other] of [
        [currentPage, currentVersion, '3.0.0'],
        ['history/setup', '3.0.0', currentVersion],
      ]) {
        for (const extension of ['html', 'md']) {
          const output = await readFile(
            path.join(fixture, 'build', `${page}.${extension}`),
            'utf8',
          );
          const text =
            extension === 'html' ? textContent(parse(output)) : output;
          assert.ok(
            text.includes(`sdk=${version}`),
            `${page}.${extension}: page binding`,
          );
          assert.ok(
            text.includes(`fragment=${version}-js`),
            `${page}.${extension}: fragment binding`,
          );
          for (const url of [
            `https://github.com/lynx-family/lynx/releases/tag/${version}`,
            `https://github.com/lynx-family/lynx/releases/download/${version}/example.apk`,
          ])
            assert.ok(output.includes(url), `${page}.${extension}: ${url}`);
          assert.ok(!text.includes(`sdk=${other}`));
          assert.ok(!output.includes(`/releases/tag/${other}`));
          assert.ok(!output.includes('{versionJson.'));
          if (page.startsWith('history/'))
            assert.ok(
              output.includes('/test/history/connect'),
              `${extension}: historical navigation with base`,
            );
        }
      }
      const llms = await readFile(
        path.join(fixture, 'build/llms-full.txt'),
        'utf8',
      );
      for (const version of [currentVersion, '3.0.0']) {
        assert.ok(llms.includes(`sdk=${version}`));
        assert.ok(llms.includes(`fragment=${version}-js`));
        assert.ok(llms.includes(`/releases/download/${version}/example.apk`));
      }
      assert.ok(!llms.includes('{versionJson.'));
    };
    await build(1);
    await verify('9.0.0', 'setup');
    const before = await readFile(
      path.join(fixture, 'build/history/setup.md'),
      'utf8',
    );
    // Current reorganizes and changes selection; retained source and context stay put.
    await write('docs/bindings.json', bindings('10.0.0'));
    await write(
      'docs/reorganized.mdx',
      await readFile(path.join(fixture, 'docs/setup.mdx'), 'utf8'),
    );
    await rm(path.join(fixture, 'docs/setup.mdx'));
    await build(2);
    await verify('10.0.0', 'reorganized');
    assert.equal(
      await readFile(path.join(fixture, 'build/history/setup.md'), 'utf8'),
      before,
    );
    completed = true;
  },
);
