import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { parseFragment } from 'parse5';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

import 'tsx/cjs';

import { loadTsxModule } from './test-support/load-tsx-module.mjs';

// Use Node's shared module cache so Radix and react-dom use the same React.
const require = createRequire(import.meta.url);
const versioning = require('../src/lib/versioning');
const { cn } = require('../src/lib/utils');
const collapsible = require('../src/components/ui/collapsible');
const tooltip = require('../src/components/ui/tooltip');
const h = React.createElement;
const siteSettings = { latestStable: '4.4', baseline: '3.2' };

async function renderer({
  sdkVersioning = siteSettings,
  ssg = false,
  page = { pagePath: 'en/guide/example.mdx', frontmatter: { since: '4.5' } },
} = {}) {
  const runtime = {
    useSite: () => ({ site: { themeConfig: { sdkVersioning } } }),
    usePage: () => ({ page }),
    useI18n:
      () =>
      (key, values = {}) =>
        `${key} ${Object.entries(values)
          .map(([k, v]) => `${k}=${v}`)
          .join(' ')}`,
  };
  const browserOnly = () => {
    throw new Error('Markdown must bypass interactive UI and themed callouts');
  };
  const shared = {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    '@rspress/core/runtime': runtime,
    '../../lib/utils': { cn },
  };
  const { useSdkSince } = await loadTsxModule(
    new URL('../src/components/version-info/useSdkSince.ts', import.meta.url),
    {
      '@rspress/core/runtime': runtime,
      '../../hooks/use-i18n': { useI18n: runtime.useI18n },
      '../../lib/versioning': versioning,
    },
  );
  const unreleasedDetails = await loadTsxModule(
    new URL(
      '../src/components/version-info/UnreleasedSdkDetails.tsx',
      import.meta.url,
    ),
    { 'react/jsx-runtime': jsxRuntime },
  );
  const { SinceIndicator } = await loadTsxModule(
    new URL(
      '../src/components/version-info/SinceIndicator.tsx',
      import.meta.url,
    ),
    {
      ...shared,
      '../ui/collapsible': collapsible,
      '../ui/tooltip': tooltip,
      './SinceIndicator.module.css': { default: { compact: 'compact' } },
      './UnreleasedSdkDetails': unreleasedDetails,
    },
  );
  const { Since } = await loadTsxModule(
    new URL('../src/components/version-info/Since.tsx', import.meta.url),
    {
      ...shared,
      './Since.css': {},
      './useSdkSince': { useSdkSince },
      './UnreleasedSdkDetails': unreleasedDetails,
      './SinceIndicator': {
        SinceIndicator: ssg ? browserOnly : SinceIndicator,
      },
      '../Callout': {
        Note: ssg ? browserOnly : ({ children }) => h('aside', null, children),
      },
    },
    { SSG_MD: ssg },
  );
  const versionInfo = await loadTsxModule(
    new URL('../src/components/version-info/index.ts', import.meta.url),
    {
      './Since': { Since },
      './UnreleasedSdkDetails': unreleasedDetails,
      './SinceIndicator': {
        SinceIndicator: ssg ? browserOnly : SinceIndicator,
      },
      './useSdkSince': { useSdkSince },
    },
  );
  const { default: PageSdkSince } = await loadTsxModule(
    new URL('../theme/versioning/PageSdkSince.tsx', import.meta.url),
    {
      ...shared,
      '@/components/version-info': versionInfo,
      '@/lib/versioning': versioning,
    },
    { SSG_MD: ssg },
  );
  return {
    local: (props) => renderToStaticMarkup(h(Since, props)),
    page: () => renderToStaticMarkup(h(PageSdkSince)),
  };
}

test('local MDX cannot override release facts, baseline or output', async () => {
  const render = await renderer();
  const released = render.local({ since: '4.3' });
  assert.match(released, /sdk-since--local/);
  assert.match(released, /sdkVersion=4\.3/);
  assert.doesNotMatch(released, /<button|<svg/);
  assert.equal(
    render.local({ since: '4.3', latestStable: '3.0', format: 'markdown' }),
    released,
  );
  assert.equal(render.local({ since: '3.2', baseline: '3.1' }), '');
  assert.throws(() => render.local({ since: 4.3 }), /quoted SDK version/);
});

test('page and local notices follow the same release metadata in both outputs', async () => {
  for (const ssg of [true, false]) {
    for (const sdkVersioning of [
      siteSettings,
      { ...siteSettings, showReleaseStatus: true },
      { ...siteSettings, showReleaseStatus: false },
      { latestStable: '4.5' },
    ]) {
      const render = await renderer({ ssg, sdkVersioning });
      const show =
        sdkVersioning.latestStable === '4.4' &&
        sdkVersioning.showReleaseStatus !== false;
      for (const output of [
        render.page(),
        render.local({ since: '4.5', showReleaseStatus: true }),
      ]) {
        assert.match(output, /sdkVersion=4\.5/);
        assert.equal(output.includes('latestStable=4.4'), show && ssg);
        assert.equal(output.includes('<button'), show && !ssg);
        if (ssg) {
          assert.doesNotMatch(output, /<blockquote|<svg|<button|<aside/);
        } else if (show) {
          assert.match(output, /aria-label="[^"]*sdk\.since\.tooltip/);
          assert.match(output, /aria-expanded="false"/);
        }
      }
    }
  }
});

test('only annotated content requires a supplied stable series', async () => {
  for (const ssg of [true, false]) {
    const render = await renderer({ sdkVersioning: null, ssg });
    assert.throws(() => render.page(), /pluginSdkSince/);
    assert.throws(
      () => render.local({ since: '4.5', latestStable: '4.5' }),
      /pluginSdkSince/,
    );
  }
});

test('baseline suppression and closed release details never hide authored children', async () => {
  const render = await renderer();
  const children = h('p', null, 'QuickJS only');
  const hidden = render.local({ since: '3.2', children });
  assert.match(hidden, /role="note"/);
  assert.match(hidden, /<p>QuickJS only<\/p>/);
  assert.doesNotMatch(hidden, /sdk-since-indicator|sdkVersion|<svg|<button/);
  const unreleased = render.local({ since: '4.5', children });
  assert.match(unreleased, /<\/button>.*<p>QuickJS only<\/p>/);
  assert.equal(render.local({ since: '3.2', children: [false, null] }), '');
  assert.match(render.local({ since: '3.2', children: 0 }), />0<\/div>/);
});

function linkHrefs(node) {
  if (node.tagName === 'a') {
    return [node.attrs.find(({ name }) => name === 'href')?.value];
  }
  return (node.childNodes ?? []).flatMap(linkHrefs);
}

test('Markdown groups release details and children once, even on frozen sites', async () => {
  for (const showReleaseStatus of [true, false]) {
    const render = await renderer({
      ssg: true,
      sdkVersioning: { ...siteSettings, showReleaseStatus },
    });
    const plain = render.local({ since: '4.5' });
    assert.equal(plain, render.page());
    assert.deepEqual(
      linkHrefs(parseFragment(plain)),
      showReleaseStatus ? ['https://github.com/lynx-family/lynx/releases'] : [],
    );
    assert.equal(
      render.local({ since: '4.5', children: h('p', null, 'QuickJS only') }),
      '<blockquote>' + plain + '<p>QuickJS only</p></blockquote>',
    );
  }
});

test('only HTML suppresses baseline indicators', async () => {
  for (const ssg of [true, false]) {
    const render = await renderer({
      ssg,
      page: { pagePath: 'zh/guide/example.md', frontmatter: { since: '3.2' } },
    });
    assert.equal(
      render.page(),
      ssg ? '<p>sdk.since.released sdkVersion=3.2</p>' : '',
    );
    assert.equal(render.local({ since: '3.2' }), render.page());
  }
});

test('page metadata is limited to handwritten guide document layouts', async () => {
  for (const page of [
    { pagePath: 'en/api/example.mdx', frontmatter: { since: '4.5' } },
    {
      pagePath: 'en/guide/example.mdx',
      pageType: 'home',
      frontmatter: { since: '4.5' },
    },
    { pagePath: 'en/guide/example.mdx' },
  ]) {
    for (const ssg of [true, false])
      assert.equal((await renderer({ page, ssg })).page(), '');
  }
});
