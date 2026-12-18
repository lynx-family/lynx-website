import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';

import {
  compareSdkVersions,
  resolveSdkSince,
  shouldHideSdkSince,
  validateSdkVersioning,
} from '../../src/lib/versioning';
import { pluginSdkSince, validatePageSdkSince } from './plugin-sdk-since';

const configUtils = {
  addPlugin() {},
  removePlugin() {},
  getI18nData: async () => ({}),
};

test('each site can hide baseline capsules without changing page version facts', () => {
  assert.equal(shouldHideSdkSince('3.2', '3.2'), true);
  assert.equal(shouldHideSdkSince('3.1', '3.2'), true);
  assert.equal(shouldHideSdkSince('3.2', '2.0'), false);
  assert.equal(shouldHideSdkSince('4.0', '3.2'), false);
  assert.equal(shouldHideSdkSince('3.2', undefined), false);
  assert.equal(shouldHideSdkSince('3.10', '3.9'), false);
  assert.equal(shouldHideSdkSince('3.9', '3.10'), true);
  assert.deepEqual(resolveSdkSince('3.2', '4.2'), {
    since: '3.2',
    isAheadOfStable: false,
  });
});

test('rejects malformed baselines and baselines beyond the stable release', () => {
  for (const baseline of [3.2, null, '3', '3.2.0', 'next', '03.2']) {
    assert.throws(
      () =>
        validateSdkVersioning({
          latestStable: '4.2',
          baseline: baseline as string,
        }),
      /sdkVersioning.baseline/,
    );
  }
  assert.throws(
    () => validateSdkVersioning({ latestStable: '3.9', baseline: '3.10' }),
    /baseline must not exceed latestStable/,
  );
  assert.doesNotThrow(() =>
    validateSdkVersioning({ latestStable: '3.10', baseline: '3.9' }),
  );
});

test('the plugin passes independent host SDK settings to the runtime theme', async () => {
  const oss = pluginSdkSince('/docs', {
    latestStable: '4.2',
    baseline: '3.2',
  });
  const consumer = pluginSdkSince('/docs', {
    latestStable: '3.9',
    baseline: '2.0',
    showReleaseStatus: false,
  });
  const ossConfig = await oss.config!(
    { themeConfig: { darkMode: true } },
    configUtils,
    false,
  );
  const consumerConfig = await consumer.config!({}, configUtils, false);
  assert.deepEqual(ossConfig.themeConfig, {
    darkMode: true,
    sdkVersioning: { latestStable: '4.2', baseline: '3.2' },
  });
  assert.deepEqual(consumerConfig.themeConfig, {
    sdkVersioning: {
      latestStable: '3.9',
      baseline: '2.0',
      showReleaseStatus: false,
    },
  });
});

test('release status accepts only a boolean and does not relax version validation', () => {
  for (const showReleaseStatus of [true, false, undefined]) {
    assert.doesNotThrow(() =>
      validateSdkVersioning({ latestStable: '4.2', showReleaseStatus }),
    );
  }
  for (const value of ['false', null, 0, {}, []]) {
    assert.throws(
      () =>
        validateSdkVersioning({
          latestStable: '4.2',
          showReleaseStatus: value as boolean,
        }),
      /sdkVersioning.showReleaseStatus must be a boolean/,
    );
  }
  assert.throws(
    () =>
      pluginSdkSince('/docs', {
        latestStable: 'next',
        showReleaseStatus: false,
      }),
    /sdkVersioning.latestStable/,
  );
  assert.throws(
    () =>
      validateSdkVersioning({
        latestStable: '4.2',
        baseline: '4.3',
        showReleaseStatus: false,
      }),
    /baseline must not exceed latestStable/,
  );
});

test('both default and explicit version files use the host’s marked release, independent of the install target', async (t) => {
  const metadata = (latest: string) =>
    JSON.stringify({
      current_version: 'next',
      LYNX_VERSION: '4.10.2',
      versions: [
        { type: 'developing', version_number: 'next', docs_link: '/next' },
        { type: 'previous', version_number: '4.8' },
        { type: 'latest', version_number: latest },
      ],
    });
  const { root } = await fixture(t, { 'public/version.json': metadata('4.9') });
  const file = path.join(root, 'public/version.json');
  for (const stable of ['4.9', '4.10']) {
    await writeFile(file, metadata(stable));
    for (const plugin of [
      pluginSdkSince(root),
      pluginSdkSince('/other-docs', { versionFile: file }),
    ]) {
      const config = await plugin.config!({}, configUtils, false);
      assert.deepEqual(config.themeConfig, {
        sdkVersioning: { latestStable: stable },
      });
    }
  }
  await writeFile(file, '{');
  assert.throws(
    () => pluginSdkSince(root),
    (error: Error) => error.message.includes(file),
  );
});

test('mainline recommends the Guide pin series unless explicitly overridden', async (t) => {
  const {
    root,
    files: [file],
  } = await fixture(t, { 'public/version.json': '{}' });
  const next = { version_number: 'next', docs_link: '/' };
  const latest = { type: 'latest', version_number: '4.3', docs_link: '/4.3' };
  const metadata = {
    current_version: 'next',
    LYNX_VERSION: '4.10.2',
    versions: [latest, next],
  };
  for (const [input, base, expected] of [
    [metadata, '/', '4.10'],
    [metadata, '/next/', '4.10'],
    [{ ...metadata, versions: [next], LYNX_VERSION: '4.11.0' }, '/', '4.11'],
    [{ ...metadata, LATEST_STABLE_SDK: '4.9' }, '/next/', '4.9'],
    [{ ...metadata, current_version: '4.3' }, '/4.3/', '4.3'],
    [
      {
        ...metadata,
        current_version: latest.version_number,
        versions: [{ ...latest, docs_link: '/' }],
      },
      '/',
      '4.3',
    ],
  ] as const) {
    await writeFile(file, JSON.stringify(input));
    const config = await pluginSdkSince(root).config!(
      { base },
      configUtils,
      false,
    );
    assert.deepEqual(config.themeConfig, {
      sdkVersioning: { latestStable: expected },
    });
  }
  for (const LYNX_VERSION of [
    undefined,
    4.1,
    'next',
    '4.10',
    '4.10.bad',
    '4.10.0-rc.1',
    '4.10.0+build.1',
    '04.10.2',
    '4.10.02',
    ' 4.10.2',
    '4.10.2\n',
    '4.10.9007199254740992',
  ]) {
    await writeFile(file, JSON.stringify({ ...metadata, LYNX_VERSION }));
    assert.throws(() => pluginSdkSince(root), /version\.json: .*LYNX_VERSION/);
  }
});

test('a host can supply only the marked release and its own notice setting', async (t) => {
  const { root } = await fixture(t, {
    'public/version.json': JSON.stringify({
      versions: [{ type: 'latest', version_number: '4.2' }],
    }),
  });
  const config = await pluginSdkSince(root, { showReleaseStatus: false })
    .config!({}, configUtils, false);
  assert.deepEqual(config.themeConfig, {
    sdkVersioning: { latestStable: '4.2', showReleaseStatus: false },
  });
});

test('an explicit stable series takes precedence and invalid values fail without fallback', async (t) => {
  const {
    root,
    files: [file],
  } = await fixture(t, { 'public/version.json': '{}' });
  const versions = [{ type: 'latest', version_number: '4.3' }];
  await writeFile(file, JSON.stringify({ versions, LATEST_STABLE_SDK: '4.5' }));
  const config = await pluginSdkSince(root, { versionFile: file }).config!(
    {},
    configUtils,
    false,
  );
  assert.deepEqual(config.themeConfig, {
    sdkVersioning: { latestStable: '4.5' },
  });
  for (const LATEST_STABLE_SDK of [null, 4.1, 'next', '4.10.0', '']) {
    await writeFile(file, JSON.stringify({ versions, LATEST_STABLE_SDK }));
    assert.throws(
      () => pluginSdkSince(root),
      /version\.json: LATEST_STABLE_SDK must be a quoted SDK version/,
    );
  }
});

test('missing, ambiguous and malformed latest releases fail with the metadata source', async (t) => {
  const {
    root,
    files: [file],
  } = await fixture(t, { 'public/version.json': '{}' });
  const entry = { type: 'latest', version_number: '4.10' };
  for (const input of [
    null,
    {},
    { versions: [] },
    { versions: [entry, entry] },
  ]) {
    await writeFile(file, JSON.stringify(input));
    assert.throws(
      () => pluginSdkSince(root),
      /version\.json: expected exactly one 'latest'/,
    );
  }
  for (const version_number of [undefined, 4.1, 'next', '4.10.0']) {
    await writeFile(
      file,
      JSON.stringify({ versions: [{ ...entry, version_number }] }),
    );
    assert.throws(
      () => pluginSdkSince(root),
      /version\.json: latest release version_number must be a quoted SDK version/,
    );
  }
});

test('release metadata alone promotes a page, preserving its SDK requirement', () => {
  assert.deepEqual(resolveSdkSince('4.3', '4.2'), {
    since: '4.3',
    isAheadOfStable: true,
  });
  for (const stable of ['4.3', '4.4', '5.0']) {
    assert.deepEqual(resolveSdkSince('4.3', stable), {
      since: '4.3',
      isAheadOfStable: false,
    });
  }
  assert.equal(resolveSdkSince(undefined, '4.3'), null);
});

test('compares version components rather than decimals or strings', () => {
  assert.equal(compareSdkVersions('4.10', '4.9'), 1);
  assert.equal(compareSdkVersions('4.9', '4.10'), -1);
  assert.equal(compareSdkVersions('4.10', '4.10'), 0);
  assert.equal(compareSdkVersions('5.0', '4.99'), 1);
});

test('rejects ambiguous or unsupported SDK versions', () => {
  for (const value of [
    4.3,
    null,
    false,
    '',
    'next',
    '4',
    '4.3.0',
    '4.3-beta.1',
    '04.3',
    '4.03',
    ' 4.3',
    '4.3\n',
    [],
    {},
    '9007199254740992.0',
  ]) {
    assert.throws(
      () => resolveSdkSince(value, '4.2'),
      /since must be a quoted/,
    );
    assert.throws(() => resolveSdkSince(undefined, value), /latestStable/);
  }
});

async function fixture(t: TestContext, documents: Record<string, string>) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'sdk-since-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files: string[] = [];
  for (const [name, content] of Object.entries(documents)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
    files.push(file);
  }
  return { root, files };
}

const page = (since?: string) =>
  since === undefined ? '# Guide\n' : `---\nsince: ${since}\n---\n# Guide\n`;

test('validates route-page facts, including mixed Markdown formats and index routes', async (t) => {
  const { root, files } = await fixture(t, {
    'en/guide/released/index.mdx': page("'4.2'"),
    'zh/guide/released/index.mdx': page("'4.2'"),
    'en/guide/new.mdx': page("'4.3'"),
    'zh/guide/new.md': page("'4.3'"),
    'en/guide/unannotated.md': page(),
    'zh/guide/unannotated.md': page(),
    'en/guide/untranslated.md': page("'4.3'"),
    'en/guide/landing.mdx': '---\npageType: home\n---\n# Overview\n',
  });
  await validatePageSdkSince(files, root, '4.2');
  await validatePageSdkSince(files, root, '4.3');
});

test('reports invalid metadata with the source filename', async (t) => {
  const { root, files } = await fixture(t, {
    'en/guide/numeric.md': page('4.10'),
    'zh/guide/invalid.md': page("'next'"),
    'en/guide/null.md': page('null'),
  });
  await assert.rejects(
    validatePageSdkSince(files, root, '4.2'),
    (error: Error) => {
      for (const file of files) assert.ok(error.message.includes(file));
      return true;
    },
  );
});

test('requires matching facts when both locale routes exist', async (t) => {
  for (const zhSince of ["'4.4'", undefined]) {
    const { root, files } = await fixture(t, {
      'en/guide/new.md': page("'4.3'"),
      'zh/guide/new.mdx': page(zhSince),
    });
    await assert.rejects(
      validatePageSdkSince(files, root, '4.2'),
      /must match/,
    );
  }
});

test('ignores non-guide sources and excluded fragments, without executing MDX', async (t) => {
  const { root, files } = await fixture(t, {
    'en/guide/new.mdx': `${page()}\nimport Fragment from './fragments/body.mdx';\n<Fragment />\n{throwUnexpected()}\n`,
    'en/guide/fragments/body.mdx': page('4.3'),
    'en/api/generated.mdx': page('4.3'),
    'en/react/guide.mdx': page('4.3'),
    'en/guide/script.mdx':
      '---javascript\nthrow new Error("must not execute")\n---\n# Guide\n',
  });
  // Only Rspress routes are supplied; importing a fragment does not enroll it.
  await validatePageSdkSince(
    files.filter((file) => !file.includes('/fragments/')),
    root,
    '4.2',
  );
});

test('ignores route pages outside the configured docs root', async (t) => {
  const { root, files } = await fixture(t, {
    'docs/en/guide/current.mdx': page("'4.2'"),
    'snapshots/4.1/en/guide/invalid.mdx': page('4.10'),
  });
  await validatePageSdkSince(files, path.join(root, 'docs'), '4.2');
});

test('rejects annotated layouts that cannot display the notice', async (t) => {
  const { root, files } = await fixture(t, {
    'en/guide/home.mdx': "---\npageType: home\nsince: '4.3'\n---\n",
  });
  await assert.rejects(validatePageSdkSince(files, root, '4.2'), /page layout/);
});
