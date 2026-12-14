import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const filePath = 'docs/en/lint-fixture.mdx';
const eslint = new ESLint({ cwd: repoRoot });
const lint = async (source, file = filePath, engine = eslint) =>
  (await engine.lintText(source, { filePath: file }))[0];

test('ESLint MDX uses the unified installation audited by the shared parser', () => {
  const projectRequire = createRequire(import.meta.url);
  const transformRequire = createRequire(
    new URL('../../packages/lynx-doc-transform/package.json', import.meta.url),
  );
  const pluginRequire = createRequire(
    projectRequire.resolve('eslint-plugin-mdx'),
  );
  const mdxRequire = createRequire(pluginRequire.resolve('eslint-mdx'));
  assert.equal(
    mdxRequire.resolve('unified'),
    transformRequire.resolve('unified'),
    'Review the MDX processor contract when ESLint and the shared parser resolve different unified installations.',
  );
});

test('the MDX gate rejects mergeable imports, preserving source and examples', async () => {
  for (const source of [
    "import { A as Local } from '@lynx';\nimport { B } from '@lynx';",
    "import Default from 'pkg';\nimport { Named } from 'pkg';",
    "import Default from 'pkg';\nimport * as Namespace from 'pkg';",
    "import {\n A,\n} from 'pkg';\nimport { B } from 'pkg';",
    "import A from './fragment.mdx';\nimport { B } from './fragment.mdx';",
    "import 'pkg';\nimport { A } from 'pkg';",
    "import 'pkg';\nimport 'pkg';",
    "import { A } from 'pkg';\n\n{/* Keep this comment. */}\n\nimport { B } from 'pkg';",
  ]) {
    const result = await lint(source);
    assert.equal(result.fatalErrorCount, 0, source);
    assert.ok(
      result.messages.some(
        ({ ruleId, severity, message }) =>
          ruleId === 'no-duplicate-imports' &&
          severity === 2 &&
          message.includes('import is duplicated'),
      ),
      source,
    );
    assert.equal(result.output, undefined);
  }

  for (const source of [
    "import * as Namespace from 'pkg';\nimport { Named } from 'pkg';",
    "import Default, { Named as Local } from 'pkg';",
    "import { A, B } from '@lynx';\nimport Fragment from './fragment.mdx';\n\n<A /><B /><Fragment />",
    "import A from './fragment.mdx';\nimport B from './fragment.mdx?raw';",
    "import 'side-effect';\nimport { A } from 'pkg';\n\n<A />",
    "import { useState } from 'react';\n\n{useState(0)[0]}",
    '# 标题 {#custom-id}\n\n中文**加粗**中文 ~~删除~~\n\n| A | B |\n| - | - |\n| 1 | 2 |',
    "# Examples\n\n`import { A } from 'pkg';`\n\n```js\nimport { A } from 'pkg';\nimport { B } from 'pkg';\n```\n\n{import('pkg')}",
  ]) {
    assert.deepEqual((await lint(source)).messages, [], source);
  }
});

test('diagnostics retain original lines and columns after Rspress preparation', async () => {
  const source = [
    '---',
    'title: 示例',
    '---',
    '',
    "import { A } from 'pkg';",
    "import { B } from 'pkg';",
    '',
    '# 标题 {#custom-id} <Banned />',
    '',
    '<A /><B />',
  ].join('\r\n');
  const engine = new ESLint({
    cwd: repoRoot,
    overrideConfig: {
      files: ['docs/**/*.mdx'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector: 'JSXOpeningElement[name.name="Banned"]',
            message: 'Banned component',
          },
        ],
      },
    },
  });
  const result = await lint(source, filePath, engine);
  const duplicate = result.messages.find(
    ({ ruleId }) => ruleId === 'no-duplicate-imports',
  );
  assert.equal(duplicate.line, 6);
  assert.equal(duplicate.column, 1);
  const component = result.messages.find(
    ({ ruleId }) => ruleId === 'no-restricted-syntax',
  );
  const heading = source.split('\r\n')[7];
  assert.equal(component.line, 8);
  assert.equal(component.column, heading.indexOf('<Banned') + 1);
  assert.equal(component.endColumn, heading.length + 1);

  // Reusing the same physical filename must not reuse the previous map.
  const next = await lint("import { A } from 'pkg';\nimport { B } from 'pkg';");
  assert.equal(next.messages[0].line, 2);
  const bom = await lint(
    "\uFEFFimport { A } from 'pkg';\nimport { B } from 'pkg';",
  );
  assert.equal(bom.messages[0].line, 2);
  assert.equal(bom.messages[0].column, 1);
  const fixing = new ESLint({ cwd: repoRoot, fix: true });
  assert.equal((await lint(source, filePath, fixing)).output, undefined);
});

test('representative integration pages keep mixed alias and fragment preludes valid', async () => {
  for (const locale of ['en', 'zh']) {
    const file = `docs/${locale}/guide/embed-lynx-to-native.mdx`;
    const source = readFileSync(path.join(repoRoot, file), 'utf8');
    assert.deepEqual((await lint(source, file)).messages, [], file);
  }
});

test('style diagnostics count CR, LF, and CRLF as single line breaks', async () => {
  for (const newline of ['\r', '\n', '\r\n']) {
    const result = await lint(
      ['{/* comment */}', '', '  <style jsx />'].join(newline),
    );
    assert.deepEqual(
      result.messages.map(({ ruleId, line, column }) => [ruleId, line, column]),
      [['lynx/no-leading-style', 3, 3]],
    );
  }
});

test('leading style blocks retain source positions across the MDX prelude', async () => {
  const result = await lint(
    [
      '---',
      'title: "示例"',
      '---',
      "import A from 'pkg';",
      '',
      'export const label = "Example";',
      '',
      '[link]: /example',
      '',
      '{/* comment */}',
      '<style jsx>{`p { color: red; }`}</style>',
      '',
      '{/* more */} <style>p</style>',
      '',
      '# Body',
      '<style />',
    ].join('\r\n'),
  );
  assert.deepEqual(
    result.messages.map(({ ruleId, severity, line, column }) => [
      ruleId,
      severity,
      line,
      column,
    ]),
    [
      ['lynx/no-leading-style', 2, 11, 1],
      ['lynx/no-leading-style', 2, 13, 14],
    ],
  );
});

test('only executable styles before body content fail admission', async () => {
  for (const body of [
    '# Heading',
    'Prose <style>p</style>',
    '`<style jsx />`',
    '~~~mdx\n<style />\n~~~',
    '<div style={{ color: "red" }} />',
    '<Card><style /></Card>',
    '{label}',
  ]) {
    const result = await lint(
      'export const label = "<style />";\n\n' + body + '\n\n<style jsx />',
    );
    assert.deepEqual(result.messages, [], body);
  }
});

test('legacy version authoring diagnostics apply only to maintained MDX code regions', async () => {
  const source = [
    '---',
    'title: "{versionJson.LYNX_VERSION}"',
    '---',
    '# 标题 {#id}',
    '',
    '> `😀 {versionJson.LYNX_VERSION}-dev`',
    '',
    '~~~text title="{versionJson.LYNX_VERSION}"',
    '{versionJson.PRIMJS_VERSION}',
    '~~~',
    '',
    'export const example = "{versionJson.LYNX_VERSION}";',
    '',
    '<X value="{versionJson.LYNX_VERSION}" />',
  ].join('\r\n');
  const result = await lint(source);
  assert.equal(result.fatalErrorCount, 0);
  assert.deepEqual(
    result.messages.map(({ ruleId, severity, line, column }) => ({
      ruleId,
      severity,
      line,
      column,
    })),
    [
      {
        ruleId: 'lynx/no-legacy-version-binding',
        severity: 2,
        line: 6,
        column: 7,
      },
      {
        ruleId: 'lynx/no-legacy-version-binding',
        severity: 2,
        line: 9,
        column: 1,
      },
    ],
  );
  assert.equal(result.output, undefined);
  const fixing = new ESLint({ cwd: repoRoot, fix: true });
  assert.equal((await lint(source, filePath, fixing)).output, undefined);
  assert.deepEqual(
    (await lint('`{{version:LYNX}} {{version:LYNX_DEV}} {{version:PRIMJS}}`'))
      .messages,
    [],
  );
  for (const file of [
    'docs/en/lynxtron/generated.mdx',
    'docs/en/api/build/generated.mdx',
    'sharedDocs/packageDocs/component.mdx',
  ]) {
    assert.ok(
      !(await lint(source, file)).messages.some(
        ({ ruleId }) => ruleId === 'lynx/no-legacy-version-binding',
      ),
    );
  }
});

test('MDX and frontmatter parse failures fail the gate without executing code', async () => {
  for (const source of [
    '# Broken\n\n<Unclosed>',
    "import { from 'pkg';",
    '---\ntitle: One\ntitle: Two\n---\n\n# Title',
  ]) {
    const result = await lint(source);
    assert.equal(result.fatalErrorCount, 1, source);
    assert.ok(result.errorCount > 0, source);
  }
  const yaml = await lint('---\ntitle: One\ntitle: Two\n---\n\n# Title');
  assert.equal(yaml.messages[0].line, 3);
  assert.deepEqual(
    (
      await lint(
        '---js\nthrow new Error("Never execute frontmatter");\n---\n\n# Title',
      )
    ).messages,
    [],
  );
  assert.deepEqual(
    (
      await lint(
        'export const value = (() => { throw new Error("Never execute MDX"); })();\n\n# Title',
      )
    ).messages,
    [],
  );
});

test('React source keeps authoring gates and allows separate type/value imports', async () => {
  assert.deepEqual(
    (
      await lint(
        "import { useState } from 'react';\nimport type { ReactNode } from 'react';",
        'src/lint-fixture.tsx',
      )
    ).messages,
    [],
  );
  const duplicate = await lint(
    "import { useState } from 'react';\nimport { useEffect } from 'react';",
    'theme/lint-fixture.tsx',
  );
  assert.equal(duplicate.messages[0].ruleId, 'no-duplicate-imports');
  const invalid = await lint(
    "import { useState } from 'react';\nfunction Component({ enabled }: { enabled: boolean }) { if (enabled) useState(0); return null; }",
    'src/lint-fixture.tsx',
  );
  assert.ok(
    invalid.messages.some(
      ({ ruleId }) => ruleId === 'react-hooks/rules-of-hooks',
    ),
  );
  const props = await lint(
    'type Component = React.FC<{ title: string }>;',
    'theme/lint-fixture.tsx',
  );
  assert.ok(
    props.messages.some(
      ({ ruleId }) => ruleId === '@typescript-eslint/no-restricted-types',
    ),
  );
});

test('CLI audits tracked MDX and explicit paths with the shared ownership policy', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'lynx-mdx-lint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (file, content) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  symlinkSync(
    path.join(repoRoot, 'node_modules'),
    path.join(root, 'node_modules'),
  );
  for (const file of [
    'eslint.config.mjs',
    'scripts/ci/documentation-files.mjs',
    'scripts/documentation-source-map.mjs',
    'scripts/lint/docs.mjs',
    'scripts/lint/mdx-processor.mjs',
    'scripts/lint/remark.mjs',
  ]) {
    write(file, '');
    copyFileSync(path.join(repoRoot, file), path.join(root, file));
  }
  const duplicate = "import { A } from 'pkg';\nimport { B } from 'pkg';";
  const file = 'docs/en/路径 example.mdx';
  const intro = 'sharedDocs/introDocs/component/Introduction.mdx';
  write(file, duplicate);
  write(intro, duplicate + '\n\n<style>\np\n</style>');
  write('docs/en/prose.md', duplicate + '\n\n<Unclosed>');
  write('docs/en/lynxtron/generated.mdx', '<Unclosed>');
  write('docs/en/api/build/generated.mdx', '<Unclosed>');
  write('sharedDocs/packageDocs/component.mdx', '<Unclosed>');
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  execFileSync('git', ['add', 'docs', 'sharedDocs'], { cwd: root });
  write('sharedDocs/untracked.mdx', duplicate);
  const run = (args = [], cwd = root) =>
    spawnSync(
      process.execPath,
      [path.join(root, 'scripts/lint/docs.mjs'), ...args],
      {
        cwd,
        encoding: 'utf8',
      },
    );
  const failed = run();
  assert.equal(failed.status, 1, failed.stderr);
  assert.match(failed.stderr, /no-duplicate-imports/);
  assert.match(failed.stderr, /lynx\/no-leading-style/);
  assert.match(failed.stderr, /introDocs\/component\/Introduction\.mdx/);
  assert.doesNotMatch(
    failed.stderr,
    /generated|untracked|component\.mdx|prose\.md/,
  );
  assert.equal(readFileSync(path.join(root, file), 'utf8'), duplicate);
  const introduction = run([intro]);
  assert.equal(introduction.status, 1, introduction.stderr);
  assert.match(introduction.stderr, /no-duplicate-imports/);
  assert.match(introduction.stderr, /lynx\/no-leading-style/);
  write(file, "import { A, B } from 'pkg';");
  write(intro, "import { A, B } from 'pkg';");
  const passed = run();
  assert.equal(passed.status, 0, passed.stderr);
  assert.match(passed.stdout, /Linted 2 site-owned MDX documents/);
  const explicit = run([path.join(root, 'sharedDocs/untracked.mdx')]);
  assert.equal(explicit.status, 1, explicit.stdout + explicit.stderr);
  assert.equal(
    run(['../sharedDocs/untracked.mdx'], path.join(root, 'docs')).status,
    1,
  );
  assert.equal(
    run(['docs/en/prose.md', 'docs/en/lynxtron/generated.mdx']).status,
    0,
  );
  assert.equal(run(['--unknown']).status, 1);
  rmSync(path.join(root, file));
  assert.equal(run().status, 0);
});
