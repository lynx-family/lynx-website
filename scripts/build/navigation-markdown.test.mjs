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

import { parseDocumentation } from '@lynx-js/lynx-doc-transform/parser';

const root = fileURLToPath(new URL('../../', import.meta.url));

function text(node) {
  return node.value ?? (node.children ?? []).map(text).join('');
}

function assertNavigation(markdown, lang) {
  const prefix = `/navigation-test${lang === 'en' ? '' : '/zh'}`;
  const expected = [
    [
      ['Layout', `${prefix}/layout#syntax`, ': Arrange your elements'],
      ['Scrolling', `${prefix}/scrolling`, ': Use scrollable elements'],
    ],
    [
      [
        'Explorer',
        `${prefix}/navigation`,
        ' (Recommended): Preview a page (iOS, Android, HarmonyOS, Web)',
      ],
      [
        'Framework',
        `${prefix}/framework`,
        ': Build an application (macOS, Windows)',
      ],
      ['External guide', 'https://example.com/guide?mode=app#setup', ''],
    ],
    [
      [
        lang === 'en' ? 'Tutorial: Product Gallery' : '教程：商品橱窗',
        `${prefix}/learn/gallery`,
        '',
      ],
      [
        lang === 'en' ? 'Tutorial: Product Detail' : '教程：商品详情',
        `${prefix}/learn/product-detail`,
        '',
      ],
    ],
    [
      ['Current tutorial', `${prefix}/navigation`, ''],
      ['External tutorial', 'https://example.com/tutorial', ''],
    ],
  ];
  const tree = parseDocumentation('navigation.md', markdown);
  const lists = tree.children.filter((node) => node.type === 'list');
  assert.equal(lists.length, expected.length);
  for (const [index, items] of expected.entries()) {
    const list = lists[index];
    assert.equal(list.ordered, false, 'Navigation is not a procedure');
    assert.equal(list.children.length, items.length);
    for (const [itemIndex, [label, href, suffix]] of items.entries()) {
      const item = list.children[itemIndex];
      assert.equal(item.children.length, 1, 'Each item has one inline body');
      const paragraph = item.children[0];
      assert.equal(paragraph.type, 'paragraph');
      const links = paragraph.children.filter((node) => node.type === 'link');
      assert.equal(links.length, 1, 'Each choice retains its own destination');
      assert.equal(
        paragraph.children[0],
        links[0],
        'The title starts the item',
      );
      assert.equal(text(links[0]), label, 'Only the title belongs in the link');
      assert.equal(links[0].url, href);
      assert.equal(
        text(paragraph),
        label + suffix,
        'Metadata stays with its item',
      );
    }
  }
  assert.doesNotMatch(markdown, /DECORATIVE_ICON|unknown-platform|\|/);
}

test(
  'navigation retains link structure in production page Markdown and llms-full',
  { timeout: 120_000 },
  async (t) => {
    const fixture = await mkdtemp(
      path.join(os.tmpdir(), 'navigation-markdown-'),
    );
    t.after(() => rm(fixture, { recursive: true, force: true }));
    await symlink(
      path.join(root, 'node_modules'),
      path.join(fixture, 'node_modules'),
      'junction',
    );
    const write = async (file, content) => {
      const target = path.join(fixture, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    };
    await write(
      'i18n.json',
      await readFile(path.join(root, 'i18n.json'), 'utf8'),
    );
    await write(
      'rspress.config.mts',
      `
import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginLess } from '@rsbuild/plugin-less';
export default {
  root: 'docs',
  outDir: 'build',
  title: 'Navigation fixture',
  base: '/navigation-test/',
  lang: 'en',
  llms: true,
  route: { cleanUrls: true },
  themeConfig: { locales: [{ lang: 'en', label: 'English' }, { lang: 'zh', label: 'Chinese' }] },
  builderConfig: {
    plugins: [pluginSass(), pluginLess()],
    resolve: { alias: {
      '@': ${JSON.stringify(path.join(root, 'src'))},
      '@route-config$': ${JSON.stringify(path.join(root, 'shared-route-config.ts'))},
      '@navigation': ${JSON.stringify(path.join(root, 'src/components'))}
    } },
    performance: { printFileSize: false, buildCache: false }
  }
};
`,
    );
    for (const lang of ['en', 'zh']) {
      const locale = lang === 'en' ? '' : '/zh';
      await write(
        `docs/${lang}/navigation.mdx`,
        `---
title: Navigation ${lang}
---
import { NextSteps } from '@navigation/NextSteps';
import { ChoiceTabs } from '@navigation/choice-tabs';
import { TutorialTabs, LearnTutorialTabs } from '@navigation/tutorial-tabs';

# Navigation ${lang}

## Follow-up navigation

<NextSteps.Root>

<NextSteps.Step title="Layout" href="/layout#syntax" description="Arrange your elements" />

<NextSteps.Step title="Scrolling" href="/scrolling" description="Use scrollable elements" />

</NextSteps.Root>

## Sibling choices

<ChoiceTabs active="explorer">
  <ChoiceTabs.Tab value="explorer" label="Explorer" href="${locale}/navigation" description="Preview a page" tag="Recommended" platforms={['ios', 'android', '|', 'harmony', 'web']} icon={<span>DECORATIVE_ICON</span>} />
  <ChoiceTabs.Tab value="framework" label="Framework" href="${locale}/framework" description="Build an application" platforms={['macos', 'windows', 'unknown-platform']} />
  <ChoiceTabs.Tab value="external" label="External guide" href="https://example.com/guide?mode=app#setup" />
</ChoiceTabs>

## Translated tutorials

<LearnTutorialTabs active="${lang === 'en' ? 'gallery' : 'product-detail'}" />

## Custom tutorials

<TutorialTabs active="current" tabs={[
  { slug: 'current', label: 'Current tutorial', href: '/navigation-test${locale}/navigation' },
  { slug: 'external', label: 'External tutorial', href: 'https://example.com/tutorial' }
]} />
`,
      );
      for (const destination of [
        'layout',
        'scrolling',
        'framework',
        'learn/gallery',
        'learn/product-detail',
      ]) {
        await write(
          `docs/${lang}/${destination}.md`,
          '# Destination\n\n## Syntax\n',
        );
      }
    }
    const result = spawnSync(
      process.execPath,
      [path.join(root, 'node_modules/@rspress/core/bin/rspress.js'), 'build'],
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
    await write('build.log', `${result.stdout ?? ''}\n${result.stderr ?? ''}`);
    assert.equal(
      result.status,
      0,
      `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`,
    );
    for (const lang of ['en', 'zh']) {
      const locale = lang === 'en' ? '' : 'zh/';
      for (const file of ['navigation.md', 'llms-full.txt']) {
        const markdown = await readFile(
          path.join(fixture, 'build', locale, file),
          'utf8',
        );
        assertNavigation(markdown, lang);
      }
      const html = await readFile(
        path.join(fixture, 'build', locale, 'navigation.html'),
        'utf8',
      );
      // HTML keeps whole-card links and non-link active cards.
      assert.match(
        html,
        /<a[^>]*href="[^"]*\/layout#syntax"[^>]*><p[^>]*><span>Layout<\/span>/,
      );
      assert.match(
        html,
        /<div[^>]*class="choice-tabs__card choice-tabs__card--active"[^>]*aria-current="page"/,
      );
      assert.equal(
        html.match(
          /<div[^>]*class="tutorial-tabs__tab tutorial-tabs__tab--active"[^>]*aria-current="page"/g,
        )?.length,
        2,
      );
      assert.match(html, /DECORATIVE_ICON/);
      assert.match(html, /choice-tabs__platform-sep/);
      // Copy Markdown uses the same published .md resource.
      assert.ok(
        html.includes(`href="/navigation-test/${locale}navigation.md"`),
      );
    }
  },
);
