import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseDocumentationWithSourceMap } from '@lynx-js/lynx-doc-transform/parser';

import { buildVirtualSource } from './check-mdx-component-props.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    jsx: 'react-jsx',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    esModuleInterop: true,
  },
  include: ['docs'],
};

const COMPONENT = `export interface PropertyDefinitionProps {
  inherited: 'yes' | 'no';
  animatable?: 'yes' | 'no';
}
export function PropertyDefinition(_props: PropertyDefinitionProps) {
  return null;
}
// Typed exports let fixtures exercise imported bindings in attribute
// expressions; this site's MDX parser only permits import/export in ESM, so
// inline const declarations are not available in documents.
export const flag: 'yes' | 'no' = 'yes';
export const literal = 'yes' as const;
export const num = 123;
export const data: any = null;
export const values = ['yes', 'no'] as const;
export const goodProps = { inherited: 'yes' as const };
export const badProps = { inherited: 123 };
export const handler = () => {};
export const eventProps = { onClick: handler };
export const maybeEventProps: { title: string } | { onCopy: () => void } =
  { title: 'plain' };
export function Required(_props: { label: string; children: import('react').ReactNode }) {
  return null;
}
export function Caption(_props: { title: import('react').ReactNode }) {
  return null;
}
export const components = { PropertyDefinition };
export function TextChild(_props: { children: string }) { return null; }
export function NumberChild(_props: { children: number }) { return null; }
export function ElementChild(_props: { children: import('react').ReactElement }) { return null; }
export function Overloaded(_props: { kind: 'text'; children: string }): null;
export function Overloaded(_props: { kind: 'number'; children: number }): null;
export function Overloaded(_props: { kind: string; children: unknown }) { return null; }
`;

/** Create an isolated Git fixture running a copied CLI with linked deps. */
function fixture(t) {
  const root = mkdtempSync(
    path.join(realpathSync(os.tmpdir()), 'mdx-component-props-'),
  );
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'scripts/ci'), { recursive: true });
  mkdirSync(path.join(root, 'scripts/lint'), { recursive: true });
  mkdirSync(path.join(root, 'docs/en'), { recursive: true });
  mkdirSync(path.join(root, 'sharedDocs/introDocs'), { recursive: true });
  mkdirSync(path.join(root, 'sharedDocs/packageDocs'), { recursive: true });
  symlinkSync(
    path.join(repoRoot, 'node_modules'),
    path.join(root, 'node_modules'),
  );
  for (const script of [
    [
      'scripts/ci/check-mdx-component-props.mjs',
      'scripts/ci/check-mdx-component-props.mjs',
    ],
    [
      'scripts/ci/documentation-files.mjs',
      'scripts/ci/documentation-files.mjs',
    ],
    [
      'scripts/ci/documentation-parser.mjs',
      'scripts/ci/documentation-parser.mjs',
    ],
    [
      'scripts/documentation-source-map.mjs',
      'scripts/documentation-source-map.mjs',
    ],
  ]) {
    copyFileSync(path.join(repoRoot, script[0]), path.join(root, script[1]));
  }
  writeFileSync(
    path.join(root, 'tsconfig.json'),
    JSON.stringify(TSCONFIG, null, 2),
  );
  writeFileSync(path.join(root, 'docs/en/_comp.tsx'), COMPONENT);
  writeFileSync(path.join(root, 'sharedDocs/introDocs/_comp.tsx'), COMPONENT);

  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Documentation tests',
        GIT_AUTHOR_EMAIL: 'tests@example.invalid',
        GIT_COMMITTER_NAME: 'Documentation tests',
        GIT_COMMITTER_EMAIL: 'tests@example.invalid',
      },
    }).trim();
  git('init', '--quiet', '--initial-branch=main');

  const write = (file, content) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  const run = (...args) =>
    spawnSync(
      process.execPath,
      [path.join(root, 'scripts/ci/check-mdx-component-props.mjs'), ...args],
      { cwd: root, encoding: 'utf8' },
    );
  const snapshot = (files) => {
    git('add', '--', ...files);
    const sha = git('commit-tree', git('write-tree'), '-m', 'Fixture baseline');
    git('update-ref', 'refs/heads/main', sha);
    return sha;
  };
  return { root, write, run, snapshot };
}

const IMPORT = "import { PropertyDefinition } from './_comp';\n";

test('catches illegal enum values and maps to original source through frontmatter and heading escapes', (t) => {
  const { write, run } = fixture(t);
  // Line 9 is the element. Frontmatter (lines 1-3) is stripped during
  // preparation and the heading `{#bad}` is escaped, so a correct source map
  // must still report the original line 9.
  write(
    'docs/en/bad.mdx',
    [
      '---',
      'title: Bad',
      '---',
      '',
      IMPORT.trimEnd(),
      '',
      '# Heading {#bad}',
      '',
      '<PropertyDefinition inherited="否" />',
    ].join('\n') + '\n',
  );
  const result = run('docs/en/bad.mdx');
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /docs\/en\/bad\.mdx:9:\d+ \[2322\] Type '"否"' is not assignable to type '"yes" \| "no"'/,
  );
});

test('passes legal yes/no literal props and correctly typed expressions without false positives', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/ok.mdx',
    [
      "import { PropertyDefinition, flag, literal } from './_comp';",
      '',
      '<PropertyDefinition inherited="yes" animatable="no" />',
      '<PropertyDefinition inherited={flag} />',
      '<PropertyDefinition inherited={literal} />',
      '<PropertyDefinition inherited={true ? "yes" : "no"} />',
      '<PropertyDefinition inherited="y&#101;s" animatable=\'n&#x6f;\' />',
    ].join('\n') + '\n',
  );
  const result = run('docs/en/ok.mdx');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Checked 1 MDX documents/);
});

test('checks alias imports, excess props and wrong-type expressions against real prop declarations', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/alias.mdx',
    [
      "import { PropertyDefinition as PD } from './_comp';",
      '',
      '<PD inherited="否" />',
    ].join('\n') + '\n',
  );
  const alias = run('docs/en/alias.mdx');
  assert.equal(alias.status, 1);
  assert.match(alias.stderr, /alias\.mdx:\d+:\d+ \[2322\]/);

  write(
    'docs/en/excess.mdx',
    [
      IMPORT.trimEnd(),
      '',
      '<PropertyDefinition inherited="yes" bogus="x" />',
    ].join('\n') + '\n',
  );
  const excess = run('docs/en/excess.mdx');
  assert.equal(excess.status, 1);
  assert.match(excess.stderr, /excess\.mdx:\d+:\d+ \[2322\]/);

  write(
    'docs/en/expr.mdx',
    [
      "import { PropertyDefinition, num } from './_comp';",
      '',
      '<PropertyDefinition inherited={num} />',
    ].join('\n') + '\n',
  );
  const expr = run('docs/en/expr.mdx');
  assert.equal(expr.status, 1);
  assert.match(
    expr.stderr,
    /expr\.mdx:\d+:\d+ \[2322\] Type 'number' is not assignable/,
  );
});

test('does not flag lowercase HTML or dynamically typed (any) values', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/html-and-any.mdx',
    [
      "import { PropertyDefinition, data } from './_comp';",
      '',
      '<div class="x" />',
      '<PropertyDefinition inherited={data} />',
    ].join('\n') + '\n',
  );
  const result = run('docs/en/html-and-any.mdx');
  assert.equal(result.status, 0, result.stderr);
});

test('audits site-maintained introDocs but skips synchronized packageDocs by default', (t) => {
  const { write, run, snapshot } = fixture(t);
  write(
    'sharedDocs/introDocs/intro.mdx',
    [IMPORT.trimEnd(), '', '<PropertyDefinition inherited="否" />'].join('\n') +
      '\n',
  );
  write(
    'sharedDocs/packageDocs/pkg/README.mdx',
    [IMPORT.trimEnd(), '', '<PropertyDefinition inherited="否" />'].join('\n') +
      '\n',
  );
  snapshot([
    'sharedDocs/introDocs/intro.mdx',
    'sharedDocs/packageDocs/pkg/README.mdx',
  ]);

  const full = run();
  assert.equal(full.status, 1);
  assert.match(full.stderr, /introDocs\/intro\.mdx.*\[2322\]/);
  assert.doesNotMatch(full.stderr, /packageDocs/);

  // Explicitly passing a non-audited path is filtered out, not checked.
  assert.equal(run('sharedDocs/packageDocs/pkg/README.mdx').status, 0);
  assert.equal(run('sharedDocs/introDocs/intro.mdx').status, 1);
});

test('rejects unknown options and treats malformed MDX as a failure', (t) => {
  const { write, run } = fixture(t);
  assert.equal(run('--unknown').status, 1);
  write(
    'docs/en/broken.mdx',
    "import { PropertyDefinition } from './_comp';\n\n<div",
  );
  const result = run('docs/en/broken.mdx');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /could not analyze document/);
});

test('checks missing props and spreads without hiding empty or invalid paired elements', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/required.mdx',
    [
      "import { PropertyDefinition, Required, goodProps, badProps } from './_comp';",
      '',
      '<PropertyDefinition />',
      '<PropertyDefinition {...badProps} />',
      '<Required label="valid">Body</Required>',
      '<Required>Body</Required>',
      '<Required label="empty"></Required>',
      '<Required label="selfclosing" />',
      '<PropertyDefinition {...goodProps} />',
    ].join('\n'),
  );
  const result = run('docs/en/required.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.match(
    result.stderr,
    /required\.mdx:3:.*Property 'inherited' is missing/,
  );
  assert.match(result.stderr, /required\.mdx:4:.*\[2322\]/);
  assert.doesNotMatch(result.stderr, /required\.mdx:(5|9):/);
  assert.match(result.stderr, /required\.mdx:6:.*missing.*label/);
  assert.match(
    result.stderr,
    /required\.mdx:7:.*Property 'children' is missing/,
  );
  assert.match(
    result.stderr,
    /required\.mdx:8:.*Property 'children' is missing/,
  );
});

test('preserves nested attribute JSX, callback scope and member component types', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/nested.mdx',
    [
      "import { PropertyDefinition, Caption, Required, components, values } from './_comp';",
      '',
      "<Caption title={<span>box's &gt; title</span>} />",
      '<Caption title={<PropertyDefinition inherited="bad" />} />',
      '{values.map(value => <PropertyDefinition inherited={value} />)}',
      '{[123].map(value => <PropertyDefinition inherited={value} />)}',
      '<components.PropertyDefinition inherited="bad" />',
      '<Caption title={values.map(value => <PropertyDefinition inherited={value} />)} />',
      '<Required label="outer"><Caption title={<Required label="inner" />} /></Required>',
    ].join('\n'),
  );
  const result = run('docs/en/nested.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /nested\.mdx:(3|5|8):/);
  assert.match(result.stderr, /nested\.mdx:4:.*\[2322\]/);
  assert.match(
    result.stderr,
    /nested\.mdx:6:.*Type 'number' is not assignable/,
  );
  assert.match(result.stderr, /nested\.mdx:7:.*\[2322\]/);
  assert.match(result.stderr, /nested\.mdx:9:.*Property 'children' is missing/);
  assert.doesNotMatch(result.stderr, /Cannot find name 'value'/);
});

test('checks each imported MDX body separately while leaving its default component opaque', (t) => {
  const { write, run, snapshot } = fixture(t);
  write(
    'docs/en/a.mdx',
    'import B from "./b.mdx";\nimport C from "./c";\n\n<B anything="allowed" />\n<C />',
  );
  write('docs/en/b.mdx', `${IMPORT}\n<PropertyDefinition inherited="bad" />`);
  write('docs/en/c.mdx', '# Shared body');
  snapshot(['docs/en/a.mdx', 'docs/en/b.mdx', 'docs/en/c.mdx']);
  const result = run();
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /a\.mdx:|c\.mdx:/);
  assert.match(result.stderr, /b\.mdx:3:.*\[2322\]/);
});

test('reports unresolved imports and uses project aliases and global declarations', (t) => {
  const { write, run } = fixture(t);
  write(
    'tsconfig.json',
    JSON.stringify({
      ...TSCONFIG,
      compilerOptions: {
        ...TSCONFIG.compilerOptions,
        paths: { '@components': ['./docs/en/_comp.tsx'] },
      },
      include: ['docs', 'global.d.ts'],
    }),
  );
  write('global.d.ts', 'declare const globalFlag: "yes" | "no";');
  write(
    'docs/en/aliases.mdx',
    'import { PropertyDefinition } from "@components";\n\n<PropertyDefinition inherited={globalFlag} />',
  );
  const valid = run('docs/en/aliases.mdx');
  assert.equal(valid.status, 0, valid.stderr);
  write(
    'docs/en/unresolved.mdx',
    'import { Missing } from "./missing";\n\n<Missing />',
  );
  const unresolved = run('docs/en/unresolved.mdx');
  assert.equal(unresolved.status, 1);
  assert.match(unresolved.stderr, /unresolved\.mdx:1:.*\[2307\]/);
});

test('keeps UTF-16 columns after BOM frontmatter, CRLF and same-line heading escapes', (t) => {
  const { write, run } = fixture(t);
  const heading = '# 中文 😀 {#id} <PropertyDefinition inherited="b&#97;d" />';
  write(
    'docs/en/coordinates.mdx',
    ['\uFEFF---', 'title: 中文 😀', '---', IMPORT.trimEnd(), '', heading].join(
      '\r\n',
    ),
  );
  const result = run('docs/en/coordinates.mdx');
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    new RegExp(
      `coordinates\\.mdx:6:${heading.indexOf('inherited') + 1} \\[2322\\]`,
    ),
  );
});

test('missing syntax ranges fail instead of silently dropping a custom element', () => {
  const prepared = parseDocumentationWithSourceMap('fixture.mdx', '<Broken />');
  const built = buildVirtualSource({ ...prepared, jsxTags: [] });
  assert.deepEqual(built.failures, [
    {
      line: 1,
      column: 1,
      code: 0,
      message: 'could not locate opening tag for <Broken>',
    },
  ]);
  const paired = parseDocumentationWithSourceMap(
    'fixture.mdx',
    '<Broken>body</Broken>',
  );
  const missingClose = buildVirtualSource({
    ...paired,
    jsxTags: paired.jsxTags.slice(0, 1),
  });
  assert.equal(
    missingClose.failures[0].message,
    'could not locate closing tag for <Broken>',
  );
});

test('keeps semicolonless exports separate from body checks and binds document props', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/scopes.mdx',
    [
      "import { PropertyDefinition, values } from './_comp'",
      '',
      'export const __mdxComponentPropsCheck = "avoid name collisions"',
      '',
      'export const mode = "yes"',
      '',
      '<PropertyDefinition inherited={mode} />',
      '<PropertyDefinition inherited={props.mode} />',
      '{values.map(value => <PropertyDefinition inherited={value} />)}',
      '{[1].map(value => <PropertyDefinition inherited={value} />)}',
      '<PropertyDefinition inherited="bad" />',
    ].join('\n'),
  );
  const result = run('docs/en/scopes.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /scopes\.mdx:(7|8|9):/);
  assert.match(
    result.stderr,
    /scopes\.mdx:10:.*Type 'number' is not assignable/,
  );
  assert.match(result.stderr, /scopes\.mdx:11:.*\[2322\]/);
  assert.doesNotMatch(result.stderr, /\[(2349|2304|2451)\]/);
});

test('checks underscore, dollar and Unicode aliases while skipping intrinsic tag names', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/names.mdx',
    [
      "import { PropertyDefinition as _PD, PropertyDefinition as $PD, PropertyDefinition as 组件 } from './_comp';",
      '',
      '<_PD inherited="yes" />',
      '<$PD inherited="yes" />',
      '<组件 inherited="yes" />',
      '<_PD inherited="bad" />',
      '<$PD inherited="bad" />',
      '<组件 inherited="bad" />',
      '<x-card arbitrary="allowed" />',
      '<svg:path arbitrary="allowed" />',
    ].join('\n'),
  );
  const result = run('docs/en/names.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /names\.mdx:(3|4|5|9|10):/);
  for (const line of [6, 7, 8]) {
    assert.match(result.stderr, new RegExp(`names\\.mdx:${line}:.*\\[2322\\]`));
  }
});

test('normalizes nested container code and maps errors to the original prop columns', (t) => {
  const { write, run } = fixture(t);
  const lines = [
    '\uFEFF---',
    'title: 中文 😀',
    '---',
    "import { PropertyDefinition, Caption, values } from './_comp';",
    '',
    '> - <PropertyDefinition',
    '>     inherited="bad"',
    '>   />',
    '',
    '> {values.map(value =>',
    '>   <PropertyDefinition inherited={value} />',
    '> )}',
    '',
    '- <Caption',
    '    title={`first',
    '    > literal`}',
    '  />',
    '',
    '> {[123].map(value =>',
    '>   <PropertyDefinition inherited={value} />',
    '> )}',
    '',
    'export const mode =',
    '  "yes"',
    '',
    '<PropertyDefinition inherited={mode} />',
  ];
  write('docs/en/containers.mdx', lines.join('\r\n'));
  const result = run('docs/en/containers.mdx');
  assert.equal(result.status, 1, result.stderr);
  const errors = result.stderr.trim().split('\n');
  assert.equal(errors.length, 2, result.stderr);
  for (const line of [7, 20]) {
    assert.match(
      result.stderr,
      new RegExp(
        `containers\\.mdx:${line}:${lines[line - 1].indexOf('inherited') + 1} \\[2322\\]`,
      ),
    );
  }
});

test('preserves quotes and greater-than characters inside nested JSX attribute code', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/quotes.mdx',
    [
      "import { Caption, PropertyDefinition } from './_comp';",
      '',
      '<Caption title={<span>box\'s &gt; "title"</span>} />',
      '<Caption title={1 > 0 ? <span>box\'s &gt; "title"</span> : null} />',
      '<Caption title={<span>box\'s &gt; "title" <PropertyDefinition inherited="bad" /></span>} />',
      '<PropertyDefinition inherited={1 > 0 ? "yes" : "no"} />',
    ].join('\n'),
  );
  const result = run('docs/en/quotes.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 1, result.stderr);
  assert.match(result.stderr, /quotes\.mdx:5:.*\[2322\]/);
});

test('decodes quoted JSX in expressions, attributes and ESM while preserving callback inference', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/_quoted.tsx',
    'export function Exact(_props: { title: "first\\n& second" }) { return null; }',
  );
  write(
    'docs/en/decoded.mdx',
    [
      "import { Caption, PropertyDefinition, values } from './_comp';",
      "import { Exact } from './_quoted';",
      '',
      'export function Example() { return <PropertyDefinition inherited="y&#101;s" />; }',
      '',
      '{<PropertyDefinition inherited="y&#101;s" animatable=\'n&#x6f;\' />}',
      '{values.map(value => <PropertyDefinition inherited={value} animatable="n&#x6f;" />)}',
      '<Caption title={<PropertyDefinition inherited="y&#101;s" />} />',
      '<div title={<PropertyDefinition inherited="y&#101;s" />} />',
      '<Caption title={<span title="&quot;&amp;">text</span>} />',
      '> {<Exact title="first',
      '>   &amp; second" />}',
    ].join('\n'),
  );
  const result = run('docs/en/decoded.mdx');
  assert.equal(result.status, 0, result.stderr);
});

test('maps errors after quoted JSX replacements and leaves JavaScript string expressions literal', (t) => {
  const { write, run } = fixture(t);
  const lines = [
    '\uFEFF---',
    'title: 中文 😀',
    '---',
    "import { Caption, PropertyDefinition } from './_comp';",
    '',
    '# 中文 😀 {#id} {<PropertyDefinition inherited="y&#101;s" animatable="b&#97;d" />}',
    '',
    '> {[123].map(value =>',
    '>   <PropertyDefinition animatable="n&#x6f;" inherited={value} />',
    '> )}',
    '',
    'export const Bad = <PropertyDefinition inherited="b&#97;d" />;',
    '',
    '<Caption title={<PropertyDefinition inherited="b&#97;d" />} />',
    '{<PropertyDefinition inherited={"y&#101;s"} />}',
  ];
  write('docs/en/decoded-errors.mdx', lines.join('\r\n'));
  const result = run('docs/en/decoded-errors.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 5, result.stderr);
  for (const line of [6, 9, 12, 14, 15]) {
    const prop = line === 6 ? 'animatable' : 'inherited';
    assert.match(
      result.stderr,
      new RegExp(
        `decoded-errors\\.mdx:${line}:${lines[line - 1].indexOf(prop) + 1} \\[2322\\]`,
      ),
    );
  }
  assert.match(result.stderr, /Type '"bad"' is not assignable/);
  assert.match(result.stderr, /Type 'number' is not assignable/);
  assert.match(result.stderr, /Type '"y&#101;s"' is not assignable/);
});

test('checks custom JSX in intrinsic attributes and spreads without checking intrinsic props', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/intrinsic.mdx',
    [
      "import { Required, PropertyDefinition, values } from './_comp';",
      '',
      '<div class="allowed" title={<PropertyDefinition inherited="yes" />} />',
      '<div title={<PropertyDefinition inherited="bad" />} />',
      '<div title={values.map(value => <PropertyDefinition inherited={value} />)} />',
      '<div {...{title: <PropertyDefinition inherited="bad" />}} />',
      '<Required label="valid">',
      '  <div title={<PropertyDefinition inherited="bad" />} />',
      '</Required>',
    ].join('\n'),
  );
  const result = run('docs/en/intrinsic.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 3, result.stderr);
  assert.doesNotMatch(result.stderr, /intrinsic\.mdx:(3|5):/);
  for (const line of [4, 6, 8]) {
    assert.match(
      result.stderr,
      new RegExp(`intrinsic\\.mdx:${line}:.*\\[2322\\]`),
    );
  }
  assert.doesNotMatch(result.stderr, /Cannot find name|Property 'class'/);
});

test('rejects event props on intrinsic and custom JSX while preserving example code', (t) => {
  const { write, run } = fixture(t);
  const lines = [
    '\uFEFF---',
    'title: 示例 😀',
    '---',
    "import { Required, PropertyDefinition, handler, values } from './_comp';",
    '',
    '# 中文 😀 {#id} <button onClick={event => event.preventDefault()} />',
    '<PropertyDefinition inherited="yes" onCopy={handler} />',
    '{values.map(value => <button onClick={handler}><PropertyDefinition inherited={value} /></button>)}',
    '<Required label="valid"><button onClick={handler} /></Required>',
    '',
    'export function Example() { return <button onClick={handler} />; }',
    '',
    '```tsx',
    '<button onClick={() => {}} />',
    '```',
    '',
    '`<button onClick={() => {}} />`',
  ];
  write('docs/en/events.mdx', lines.join('\r\n'));
  const result = run('docs/en/events.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 5, result.stderr);
  for (const line of [6, 7, 8, 9, 11]) {
    const name = line === 7 ? 'onCopy' : 'onClick';
    assert.match(
      result.stderr,
      new RegExp(
        `events\\.mdx:${line}:${lines[line - 1].indexOf(name) + 1} event callback prop '${name}'`,
      ),
    );
  }
  assert.doesNotMatch(result.stderr, /implicit.*any|events\.mdx:(14|17):/);
});

test('rejects event props hidden in spreads and requires statically known spread keys', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/spread-events.mdx',
    [
      "import { Required, PropertyDefinition, eventProps, maybeEventProps, goodProps, data } from './_comp';",
      '',
      '<button {...{onClick: event => event.preventDefault()}} />',
      '<button {...eventProps} />',
      '<PropertyDefinition inherited="yes" {...eventProps} />',
      '{<button {...eventProps} />}',
      '<Required label="valid"><button {...eventProps} /></Required>',
      '<button {...maybeEventProps} />',
      '<button {...data} />',
      '<PropertyDefinition {...goodProps} />',
      '<div {...{title: "plain"}} />',
    ].join('\n'),
  );
  const result = run('docs/en/spread-events.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 7, result.stderr);
  for (const line of [3, 4, 5, 6, 7]) {
    assert.match(
      result.stderr,
      new RegExp(`spread-events\\.mdx:${line}:.*event callback prop 'onClick'`),
    );
  }
  assert.match(
    result.stderr,
    /spread-events\.mdx:8:.*event callback prop 'onCopy'/,
  );
  assert.match(result.stderr, /spread-events\.mdx:9:.*statically known keys/);
  assert.doesNotMatch(result.stderr, /spread-events\.mdx:(10|11):/);
  assert.doesNotMatch(result.stderr, /implicit.*any/);
});

test('rejects unbounded string, template and mapped string indexes while allowing finite, numeric and symbol keys', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/_indexes.tsx',
    [
      'export const templateEvents: Record<`on${string}`, () => void> = { onClick: () => {} };',
      'export const broadProps: Record<string, string> = { title: "text" };',
      'export const dataProps: Record<`data-${string}`, string> = { "data-id": "id" };',
      'export const mappedStringEvents: Record<Uncapitalize<string>, () => void> = { onClick: () => {} };',
      'export const unionProps: { title: string } | Record<`on${string}`, () => void> = { title: "text" };',
      'export const finiteProps: Record<"title" | "id", string> = { title: "text", id: "id" };',
      'export const finiteTemplateProps: Record<`data-${"id" | "label"}`, string> = { "data-id": "id", "data-label": "text" };',
      'export const numericProps: Record<number, string> = { 0: "text" };',
      'export const symbolProps: Record<symbol, string> = {};',
    ].join('\n'),
  );
  const imports = [
    "import { PropertyDefinition, Required } from './_comp';",
    "import { templateEvents, broadProps, dataProps, mappedStringEvents, unionProps, finiteProps, finiteTemplateProps, numericProps, symbolProps } from './_indexes';",
    '',
  ];
  const lines = [
    ...imports,
    '<button {...templateEvents} />',
    '<PropertyDefinition inherited="yes" {...templateEvents} />',
    '{<button {...templateEvents} />}',
    '{<PropertyDefinition inherited="yes" {...templateEvents} />}',
    '<Required label="text"><button {...templateEvents} /></Required>',
    '<div {...broadProps} />',
    '<div {...dataProps} />',
    '<div {...unionProps} />',
    '<button {...mappedStringEvents} />',
    '',
    'export function Example() { return <button {...templateEvents} />; }',
  ];
  write('docs/en/indexes.mdx', lines.join('\n'));
  write(
    'docs/en/finite-keys.mdx',
    [
      ...imports,
      '<button {...finiteProps} />',
      '{<div {...finiteTemplateProps} />}',
      '<PropertyDefinition inherited="yes" {...numericProps} {...symbolProps} />',
    ].join('\n'),
  );
  const result = run('docs/en/indexes.mdx', 'docs/en/finite-keys.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 10, result.stderr);
  for (const line of [4, 5, 6, 7, 8, 9, 10, 11, 12, 14]) {
    assert.match(
      result.stderr,
      new RegExp(
        `indexes\\.mdx:${line}:${lines[line - 1].indexOf('{...') + 1} MDX spread props must have statically known keys`,
      ),
    );
  }
  assert.doesNotMatch(result.stderr, /finite-keys\.mdx:/);
});

test('allows render callbacks in MDX and event handlers owned by imported TSX components', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/_interactive.tsx',
    'export function Interactive() { return <button onClick={() => {}}>Copy</button>; }',
  );
  write(
    'docs/en/render.mdx',
    [
      "import { Interactive } from './_interactive';",
      "import { PropertyDefinition, Caption, values } from './_comp';",
      '',
      '<Interactive />',
      '{values.map(value => <PropertyDefinition inherited={value} />)}',
      '<Caption title={values.map(value => <PropertyDefinition inherited={value} />)} />',
    ].join('\n'),
  );
  const result = run('docs/en/render.mdx');
  assert.equal(result.status, 0, result.stderr);
});

test('loads virtual files when native paths use Windows separators', (t) => {
  const { root, write } = fixture(t);
  write(
    'docs/en/windows.mdx',
    `${IMPORT}\n<PropertyDefinition inherited="bad" />`,
  );
  // Model only the native virtual-path spelling; real fixture files remain
  // accessible on the current OS. TypeScript normalizes the host requests.
  write(
    'windows-paths.mjs',
    `import path from 'node:path';
const join = path.join;
path.sep = '\\\\';
path.join = (...parts) => {
  const joined = join(...parts);
  return parts.at(-1)?.endsWith('.mdxcheck.tsx')
    ? joined.replaceAll('/', '\\\\')
    : joined;
};
`,
  );
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      path.join(root, 'windows-paths.mjs'),
      path.join(root, 'scripts/ci/check-mdx-component-props.mjs'),
      'docs/en/windows.mdx',
    ],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /windows\.mdx:3:.*\[2322\]/);
});

test('retains child types for overloads, expressions and structured Markdown', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/children.mdx',
    [
      "import { TextChild, NumberChild, ElementChild, Overloaded, Required } from './_comp';",
      '',
      '<TextChild>plain &amp; text</TextChild>',
      '<TextChild>{123}</TextChild>',
      '<NumberChild>{123}</NumberChild>',
      '<NumberChild>wrong</NumberChild>',
      '<Overloaded kind="text">valid</Overloaded>',
      '<Overloaded kind="number">{123}</Overloaded>',
      '<Overloaded kind="text">{123}</Overloaded>',
      '<ElementChild>',
      '',
      '**Markdown** body',
      '',
      '</ElementChild>',
      '<Required label="valid">{null}</Required>',
      '<TextChild><div /></TextChild>',
    ].join('\n'),
  );
  const result = run('docs/en/children.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /children\.mdx:(3|5|7|8|10|15):/);
  for (const line of [4, 6, 9, 16]) {
    assert.match(result.stderr, new RegExp(`children\\.mdx:${line}:`));
  }
  assert.match(result.stderr, /children\.mdx:9:.*\[2769\]/);
});

test('maps parser errors after heading preparation to original UTF-16 columns', (t) => {
  const { write, run } = fixture(t);
  const heading = '# 中文 😀 {#id} {1 + }';
  write(
    'docs/en/parse-position.mdx',
    ['\uFEFF---', 'title: 示例', '---', heading].join('\r\n'),
  );
  const result = run('docs/en/parse-position.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.match(
    result.stderr,
    new RegExp(`parse-position\\.mdx:4:${heading.lastIndexOf('}') + 1} `),
  );
});

test('does not count non-rendered definitions as children but checks footnote components', (t) => {
  const { write, run } = fixture(t);
  write(
    'docs/en/definitions.mdx',
    [
      "import { Required, PropertyDefinition } from './_comp';",
      '',
      '<Required label="definition">',
      '',
      '[link]: /url',
      '',
      '</Required>',
      '',
      '<Required label="footnote">',
      '',
      '[^note]: <PropertyDefinition inherited="bad" />',
      '',
      '</Required>',
      '',
      '<Required label="with-body">',
      '',
      '[valid]: /url',
      '',
      'Body',
      '',
      '</Required>',
    ].join('\n'),
  );
  const result = run('docs/en/definitions.mdx');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr.trim().split('\n').length, 3, result.stderr);
  assert.match(
    result.stderr,
    /definitions\.mdx:3:.*Property 'children' is missing/,
  );
  assert.match(
    result.stderr,
    /definitions\.mdx:9:.*Property 'children' is missing/,
  );
  assert.match(result.stderr, /definitions\.mdx:11:.*\[2322\]/);
});

test('allows aliased MDX imports using the project ambient module declaration', (t) => {
  const { write, run } = fixture(t);
  write(
    'tsconfig.json',
    JSON.stringify({
      ...TSCONFIG,
      compilerOptions: {
        ...TSCONFIG.compilerOptions,
        paths: { '@docs/*': ['./docs/en/*'] },
      },
    }),
  );
  write(
    'docs/modules.d.ts',
    'declare module "*.mdx" { const Page: any; export default Page; }',
  );
  write('docs/en/shared.mdx', '# Shared');
  write(
    'docs/en/imports.mdx',
    'import Shared from "@docs/shared.mdx";\n\n<Shared anything="allowed" />',
  );
  const result = run('docs/en/imports.mdx');
  assert.equal(result.status, 0, result.stderr);
});

test('skips deleted paths and non-owned documents but accepts untracked MDX', (t) => {
  const { root, write, run, snapshot } = fixture(t);
  write('docs/en/old.mdx', '# Old');
  snapshot(['docs/en/old.mdx']);
  rmSync(path.join(root, 'docs/en/old.mdx'));
  write('docs/en/new.mdx', `${IMPORT}\n<PropertyDefinition inherited="bad" />`);
  write('docs/en/lynxtron/excluded.mdx', '<Unclosed');
  write('docs/en/api/build/excluded.mdx', '<Unclosed');
  write('docs/en/example.md', '<Unclosed');
  assert.equal(
    run(
      'docs/en/old.mdx',
      'docs/en/example.md',
      'docs/en/lynxtron/excluded.mdx',
      'docs/en/api/build/excluded.mdx',
    ).status,
    0,
  );
  assert.equal(run('docs/en/new.mdx').status, 1);
  assert.equal(run().status, 0);
});
