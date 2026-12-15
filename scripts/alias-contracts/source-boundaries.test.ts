import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { loadContracts } from './check-registry.js';
import { runtimeSourceCorpus } from './check-runtime-boundaries.js';
import { checkSourcePlacement } from './check-source-placement.js';
import { documentationSourceError } from './documentation-sources.js';
import { checkRuntimeBoundaries } from './runtime-boundaries.js';
import type { Runtime } from './runtime.js';
import { sourceFiles } from './source-files.js';
import { localStylesheet, stylesheetImports } from './stylesheets.js';

function fixture(t: TestContext) {
  mkdirSync('node_modules/.cache', { recursive: true });
  const cwd = mkdtempSync(
    path.resolve('node_modules/.cache/source-boundaries-'),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file: string, content: string) => {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), content);
  };
  write('package.json', '{"private":true}');
  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        moduleResolution: 'bundler',
        module: 'esnext',
        allowImportingTsExtensions: true,
        paths: {
          '@page': ['./docs/data.ts'],
          '@version-data': ['./docs/public/version.json'],
        },
        resolveJsonModule: true,
      },
    }),
  );
  execFileSync('git', ['init', '-q'], { cwd });
  return { cwd, write };
}

test('ordinary data modules retain their bounded syntax', () => {
  for (const [file, content] of [
    [
      'examples.ts',
      `import type { Props } from '@lynx';
      const first = {code: 'export default () => <div />', value: -1};
      export const data = [first, {code: \`import("./example")\`}] as const;
      export type Example = typeof data;`,
    ],
    ['intro.ts', `export const text = 'a' + 'b'; export default {text};`],
    ['data.ts', 'export { type Demo } from "./examples";'],
    ['data.ts', "const entries = ['intro']; export { entries };"],
  ])
    assert.equal(documentationSourceError(file!, content!), undefined);
  for (const [file, content] of [
    ['docs/_blog/view.tsx', 'export default () => <div />'],
    ['docs/_blog/style.module.less', '.root {}'],
    ['data.ts', 'export function layout() { return 1; }'],
    ['metadata.ts', 'export const data = fetch("/example");'],
    ['data.ts', 'export { default } from "./renderer";'],
    ['data.ts', 'export { type Demo, value } from "./examples";'],
    ['data.ts', 'export {} from "./examples";'],
    ['data.ts', "export { entries }; const entries = ['intro'];"],
    ['data.ts', 'await using data = {}; export default data;'],
    ['data.ts', 'export default data => data.map(item => item);'],
    ['meta.js', 'module.exports = meta => meta;'],
  ])
    assert.ok(documentationSourceError(file!, content!), file);
  assert.throws(() =>
    documentationSourceError('data.ts', 'export const x = ;'),
  );
});

test('navigation permits ordinary JavaScript without method or statement allowlists', () => {
  for (const content of [
    `function unique(items) {
      let names = [];
      return items.reduce((result, {name, ...item}) => {
        if (names.indexOf(name) === -1) {
          names.push(name);
          result.push({name, ...item});
        }
        return result;
      }, []);
    }
    module.exports = function(meta) {
      let result = unique(meta);
      result.splice(1, 0, {type: 'divider'});
      for (const item of result) {
        if (item.name) item.label = item.name.toUpperCase();
      }
      return result.toReversed();
    };`,
    `const extra = require('./extra.json');
    module.exports = (meta = [], ...rest) => meta.concat(extra, rest.flat());`,
    `import extra from './extra.json';
    export default meta => [...meta, ...extra];`,
    `const code = 'import React from "react"; <div />';
    module.exports = [{label: code}];`,
    'import type { Props } from "@ai"; module.exports = [];',
    'export { type Props } from "@ai";',
    'const { join } = require("node:path"); module.exports = [{name: join("guide", "intro")}];',
    'const slug = require("@example/navigation"); module.exports = [{name: slug("intro")}];',
  ])
    assert.equal(documentationSourceError('_meta.js', content), undefined);
  assert.throws(() =>
    documentationSourceError('_meta.js', 'module.exports = ;'),
  );
});

test('navigation rejects website aliases, rendering imports, JSX and uninspectable module requests', () => {
  for (const content of [
    'module.exports = () => <div />;',
    'module.exports = () => { function view() { return <><div /></>; } return []; };',
    'import React from "react"; module.exports = () => React.createElement("div");',
    'const {jsx} = require("react/jsx-runtime"); module.exports = () => jsx("div", {});',
    'export {default} from "@theme";',
    'const {Card} = require("@lynx");',
    'import { Go } from "@lynx-ui";',
    'import { Studio } from "@luna";',
    'export * from "@api-status";',
    'import versions from "@version-data"; export default versions;',
    'const routes = require("@route-config"); module.exports = routes;',
    'import config from "@og-config"; export default config;',
    'const { helper } = require("@/utils");',
    'import { helper } from "@site/helper";',
    'export * from "@docs/guide";',
    'import("@rspress/core/runtime");',
    'import "./navigation.module.scss?inline";',
    'import { Card } from "@ai";',
    'const { Card } = require("@ai");',
    'import("@ai");',
    'export * from "@ai";',
    'import "@ai?raw";',
  ])
    assert.match(
      documentationSourceError('_meta.js', content) ?? '',
      /JSX|rendering dependency|website alias/,
      content,
    );
  for (const content of [
    'module.exports = () => import("../" + name);',
    'const meta = require(target);',
    'require.resolve("./view");',
    'require["resolve"]("./view");',
    'require["context"]("./views");',
    'import.meta.glob("./*.js");',
    'import.meta["resolve"]("./view");',
    'import.meta["glob"]("./*.js");',
    'import.meta["globEager"]("./*.js");',
  ])
    assert.throws(
      () => documentationSourceError('_meta.js', content),
      /computed module requests|indirect module lookup/,
      content,
    );
});

test('navigation imports retain documentation boundaries across request forms and symlinks', (t) => {
  const { cwd, write } = fixture(t);
  write('docs/extra.ts', 'export default [{name: "intro"}];');
  write('docs/_meta.js', 'import extra from "./extra"; export default extra;');
  assert.deepEqual(checkSourcePlacement(cwd).errors, []);

  for (const content of [
    'import data from "../src/data"; export default data;',
    'module.exports = require("../theme/data");',
    'export {default} from "../src/data";',
    'module.exports = () => import("../src/missing?raw");',
  ]) {
    write('docs/_meta.js', content);
    assert.ok(
      checkSourcePlacement(cwd).errors.some((error) =>
        error.includes('runtime source through relative paths'),
      ),
      content,
    );
  }
  write('docs/_meta.js', 'module.exports = require("./public/data");');
  assert.ok(
    checkSourcePlacement(cwd).errors.some((error) =>
      error.includes('public assets as modules'),
    ),
  );
  write('src/data.ts', 'export default [];');
  symlinkSync(
    path.join(cwd, 'src/data.ts'),
    path.join(cwd, 'docs/linked-data.ts'),
  );
  write('docs/_meta.js', 'module.exports = require("./linked-data.ts");');
  assert.ok(
    checkSourcePlacement(cwd).errors.some((error) =>
      error.includes('runtime source through relative paths'),
    ),
  );
  write('src/data.js', 'module.exports = [];');
  symlinkSync(path.join(cwd, 'src/data.js'), path.join(cwd, 'docs/linked.js'));
  symlinkSync(path.join(cwd, 'src/data.ts'), path.join(cwd, 'docs/entry.ts'));
  for (const content of [
    'module.exports = require("./linked");',
    'import data from "./entry"; export default data;',
    'import data from "./entry.js"; export default data;',
  ]) {
    write('docs/_meta.js', content);
    assert.ok(
      checkSourcePlacement(cwd).errors.some(
        (error) =>
          error.startsWith('docs/_meta.js:') &&
          error.includes('runtime source through relative paths'),
      ),
      content,
    );
  }
  write('docs/public/value.ts', 'export default [];');
  symlinkSync(
    path.join(cwd, 'docs/public/value.ts'),
    path.join(cwd, 'docs/public-link.ts'),
  );
  write(
    'docs/_meta.js',
    'import data from "./public-link"; export default data;',
  );
  assert.ok(
    checkSourcePlacement(cwd).errors.some((error) =>
      error.includes('public assets as modules'),
    ),
  );
  // Bare directory requests retain the resolved-target boundary even when
  // their lexical path stays within docs. Do not execute package entry code.
  for (const [main, message] of [
    ['../src/components/data.cjs', 'runtime source through relative paths'],
    ['./public/value.ts', 'public assets as modules'],
  ]) {
    // Node caches package metadata, so each directory-entry policy gets a
    // separate package instead of changing main after its first resolution.
    const { cwd: entryCwd, write: entryWrite } = fixture(t);
    entryWrite('src/components/data.cjs', 'module.exports = [];');
    entryWrite('docs/public/value.ts', 'export default [];');
    entryWrite('docs/package.json', JSON.stringify({ main }));
    for (const [file, request] of [
      ['docs/_meta.js', '.'],
      ['docs/en/_meta.js', '..'],
    ]) {
      entryWrite(file!, `module.exports = require("${request}");`);
      assert.ok(
        checkSourcePlacement(entryCwd).errors.some(
          (error) => error.startsWith(`${file}:`) && error.includes(message!),
        ),
        `${file}: ${request}`,
      );
    }
  }
});

test('authoritative and ignored prepared sources are checked, including symlink aliases', (t) => {
  const { cwd, write } = fixture(t);
  write('.gitignore', 'docs/_blog/\ndocs/.hidden/\n');
  write(
    'docs/page.mdx',
    '```tsx\nexport function Example() { return <div /> }\n```',
  );
  write('sharedDocs/data.ts', 'export const data = [{code: "<Component />"}];');
  assert.deepEqual(checkSourcePlacement(cwd).errors, []);
  write('docs/_blog/agent-lynx/_showcases.tsx', 'export default () => <div />');
  write('docs/_blog/agent-lynx/index.module.less', '.root {}');
  write('docs/.hidden/meta.ts', 'export const make = () => 1;');
  write('src/components/layout.ts', 'export const layout = () => 1;');
  symlinkSync(
    path.join(cwd, 'src/components/layout.ts'),
    path.join(cwd, 'docs/data.ts'),
  );
  const result = checkSourcePlacement(cwd);
  assert.equal(result.errors.length, 4);
  assert.ok(result.errors.some((error) => error.includes('docs/data.ts')));
  symlinkSync(path.join(cwd, 'docs'), path.join(cwd, 'docs/cycle'));
  assert.throws(() => sourceFiles(cwd, ['docs']), /cyclic/);
});

test('only docs/_ai permits new producer implementations, including nested files and styles', (t) => {
  const { cwd, write } = fixture(t);
  const producer = 'node_modules/@lynx-js/skills-docs';
  write(`${producer}/package.json`, '{"name":"@lynx-js/skills-docs"}');
  write(
    `${producer}/manifest.json`,
    JSON.stringify({
      sharedContent: [{ source: 'content/_ai', destination: '_ai' }],
    }),
  );
  const content = 'export default () => <div />;';
  for (const [file, source] of [
    ['new-component/index.tsx', content],
    ['new-component/index.module.less', '.root {}'],
    ['new-component/_palette.dark.scss', '$color: red;'],
    ['new-component/entry.scss', '@use "./palette.dark";'],
  ]) {
    write(`${producer}/content/_ai/${file}`, source!);
    write(`docs/_ai/${file}`, source!);
  }
  assert.deepEqual(checkSourcePlacement(cwd).errors, []);

  // Producer styles retain import boundaries, regardless of the placement waiver.
  write(`${producer}/content/_ai/new-component/local.less`, '.local {}');
  write('docs/_ai/new-component/local.less', '.local {}');
  for (const content of [
    '@import (reference) "./local.less";',
    '@import (reference) "local";',
    '@import url("HTTPS://example.com/Theme.css?X=Y");',
  ]) {
    write(`${producer}/content/_ai/new-component/index.module.less`, content);
    write('docs/_ai/new-component/index.module.less', content);
    assert.deepEqual(checkSourcePlacement(cwd).errors, []);
  }
  write('src/styles/base.less', '.base {}');
  write('docs/public/style.css', '.asset {}');
  symlinkSync(
    path.join(cwd, 'src/styles/base.less'),
    path.join(cwd, 'docs/_ai/linked.less'),
  );
  for (const content of [
    '@import "../../../src/styles/base.less";',
    '@import "../../public/style.css";',
    '@import "../linked.less";',
    '@import "@{computed}.less";',
  ]) {
    write(`${producer}/content/_ai/new-component/index.module.less`, content);
    write('docs/_ai/new-component/index.module.less', content);
    assert.ok(
      checkSourcePlacement(cwd).errors.some((error) =>
        error.startsWith('docs/_ai/new-component/index.module.less:'),
      ),
      content,
    );
  }
  rmSync(path.join(cwd, 'docs/_ai/linked.less'));
  write(`${producer}/content/_ai/new-component/index.module.less`, '.root {}');
  write('docs/_ai/new-component/index.module.less', '.root {}');

  for (const root of [
    'docs/_blog',
    'docs/_ai-other',
    'docs/en/_ai',
    'sharedDocs/_ai',
  ])
    write(`${root}/view.tsx`, content);
  assert.equal(checkSourcePlacement(cwd).errors.length, 4);

  // Placement debt never waives public-asset import policy.
  const importing = 'import "../public/asset"; export default () => <div />;';
  write(`${producer}/content/_ai/view.tsx`, importing);
  write('docs/_ai/view.tsx', importing);
  assert.ok(
    checkSourcePlacement(cwd).errors.some(
      (error) =>
        error.includes('docs/_ai/view.tsx') &&
        error.includes('public assets as modules'),
    ),
  );
});

test('legacy directory still requires producer content and rejects edits, tracking and symlink redirects', (t) => {
  const { cwd, write } = fixture(t);
  const producer = 'node_modules/@lynx-js/skills-docs';
  write(`${producer}/package.json`, '{"name":"@lynx-js/skills-docs"}');
  write(
    `${producer}/manifest.json`,
    JSON.stringify({
      sharedContent: [{ source: 'content/_ai', destination: '_ai' }],
    }),
  );
  for (const [name, content] of [
    ['demo-frame.tsx', 'export default () => <div />;'],
    ['README.md', '# Producer documentation'],
    ['page.mdx', 'export const View = () => <div />;\n\n<View />'],
  ]) {
    const file = `docs/_ai/${name}`;
    const source = `${producer}/content/_ai/${name}`;
    write(source, content!);
    write(file, content!);
    assert.deepEqual(checkSourcePlacement(cwd).errors, []);
    const rejected = () =>
      assert.ok(
        checkSourcePlacement(cwd).errors.some((error) =>
          error.startsWith(`${file}:`),
        ),
        name,
      );
    rmSync(path.join(cwd, source));
    rejected();
    write(source, content!);
    write(file, `${content}\nEdited`);
    rejected();
    rmSync(path.join(cwd, file));
    symlinkSync(path.join(cwd, source), path.join(cwd, file));
    rejected();
    rmSync(path.join(cwd, file));
    write(file, content!);
    execFileSync('git', ['add', file], { cwd });
    rejected();
    execFileSync('git', ['rm', '--cached', '-q', file], { cwd });
    // Matching bytes do not legalize a redirected producer source either.
    write(`${producer}/other`, content!);
    rmSync(path.join(cwd, source));
    symlinkSync(path.join(cwd, producer, 'other'), path.join(cwd, source));
    rejected();
    rmSync(path.join(cwd, source));
    write(source, content!);
  }
});

test('producer manifest and mount roots stay below the canonical installed package', (t) => {
  for (const redirected of ['content/_ai', 'content', 'manifest.json']) {
    const { cwd, write } = fixture(t);
    const installed = 'node_modules/.pnpm/skills-docs/package';
    write(`${installed}/package.json`, '{"name":"@lynx-js/skills-docs"}');
    const manifest = JSON.stringify({
      sharedContent: [{ source: 'content/_ai', destination: '_ai' }],
    });
    write(`${installed}/manifest.json`, manifest);
    const content = 'export default () => <div />;';
    write(`${installed}/content/_ai/view.tsx`, content);
    write('docs/_ai/view.tsx', content);
    mkdirSync(path.join(cwd, 'node_modules/@lynx-js'), { recursive: true });
    symlinkSync(
      path.join(cwd, installed),
      path.join(cwd, 'node_modules/@lynx-js/skills-docs'),
    );
    // Linking the whole package is ordinary pnpm installation behavior.
    assert.deepEqual(checkSourcePlacement(cwd).errors, []);
    if (redirected === 'manifest.json') {
      write('other-package/manifest.json', manifest);
      write('other-package/content/_ai/view.tsx', content);
      write(`${installed}/content/_ai/view.tsx`, 'export const local = 1;');
      rmSync(path.join(cwd, installed, redirected));
      symlinkSync(
        path.join(cwd, 'other-package/manifest.json'),
        path.join(cwd, installed, redirected),
      );
      assert.ok(
        checkSourcePlacement(cwd).errors.some(
          (error) =>
            error.startsWith('docs/_ai/view.tsx:') &&
            error.includes('producer manifest has a symlink redirect'),
        ),
      );
      continue;
    }
    const outside = 'other-package/content';
    write(
      `${outside}/${redirected === 'content' ? '_ai/' : ''}view.tsx`,
      content,
    );
    rmSync(path.join(cwd, installed, redirected), { recursive: true });
    symlinkSync(path.join(cwd, outside), path.join(cwd, installed, redirected));
    assert.ok(
      checkSourcePlacement(cwd).errors.some(
        (error) =>
          error.startsWith('docs/_ai/view.tsx:') &&
          error.includes('producer mount has a symlink redirect'),
      ),
      redirected,
    );
  }
});

test('runtime roots stay at their declared checkout positions even when empty', async (t) => {
  const contracts = await loadContracts();
  for (const unit of ['src', 'theme']) {
    const { cwd } = fixture(t);
    const outside = fixture(t);
    mkdirSync(path.join(cwd, unit));
    // A whole-checkout symlink does not relocate an individual unit.
    symlinkSync(cwd, path.join(cwd, 'checkout-link'));
    assert.deepEqual(
      runtimeSourceCorpus(path.join(cwd, 'checkout-link'), contracts),
      [],
    );
    rmSync(path.join(cwd, unit), { recursive: true });
    mkdirSync(path.join(outside.cwd, 'unit'));
    symlinkSync(path.join(outside.cwd, 'unit'), path.join(cwd, unit));
    const rejected = () =>
      assert.throws(
        () => runtimeSourceCorpus(cwd, contracts),
        /runtime root escapes its declared runtime unit/,
        unit,
      );
    rejected();
  }
  const { cwd, write } = fixture(t);
  write('src/components/value.ts', 'export {};');
  symlinkSync(path.join(cwd, 'src'), path.join(cwd, 'theme'));
  assert.throws(
    () => runtimeSourceCorpus(cwd, contracts),
    /runtime root escapes its declared runtime unit/,
  );
});

test('runtime units preserve cross-area internal imports but reject missing, cross-unit and document targets', async (t) => {
  const { cwd, write } = fixture(t);
  const contracts = await loadContracts();
  write('src/hooks/value.ts', 'export const value = 1;');
  write('src/components/a.ts', `import {value} from '../hooks/value';`);
  const paths: Record<string, string | undefined> = {
    '../hooks/value': 'src/hooks/value.ts',
    '../../theme/value': 'theme/value.ts',
    '@page': 'docs/data.ts',
    '@version-data': 'docs/public/version.json',
    './asset.svg?raw': undefined,
    './escape': 'docs/data.ts',
  };
  const runtime: Runtime = {
    explicitAliases: {},
    environments: [
      {
        name: 'web',
        aliases: {},
        resolve: async (_file, request) =>
          paths[request] ? path.join(cwd, paths[request]!) : undefined,
      },
    ],
    close: async () => {},
  };
  const run = (units: readonly string[] = ['src', 'theme']) =>
    checkRuntimeBoundaries(
      cwd,
      contracts,
      runtimeSourceCorpus(cwd, contracts, units),
      runtime,
      units,
    );
  assert.deepEqual(await run(), []);
  // Source areas can share a unit. Splitting them in the supplied policy must
  // reject the same dependency that the intact src unit permits.
  assert.ok(
    (await run(['src/components', 'src/hooks', 'theme'])).some(
      (error) =>
        error.includes('../hooks/value') &&
        error.includes('leaves its intact runtime unit'),
    ),
  );
  write('theme/value.ts', 'export const value = 2;');
  write('docs/data.ts', 'export const value = 3;');
  write('docs/public/version.json', '{}');
  write(
    'src/components/a.ts',
    `import '../../theme/value'; import '@page';
    import type { value } from '../../theme/value';
    import './asset.svg?raw'; import './escape'; import version from '@version-data';`,
  );
  const errors = await run();
  for (const expected of [
    'leaves its intact runtime unit',
    'target does not resolve',
  ])
    assert.ok(
      errors.some((error) => error.includes(expected)),
      expected,
    );
  assert.ok(
    errors.some(
      (error) =>
        error.includes('@page:') &&
        error.includes('runtime must not depend on documentation'),
    ),
    errors.join('\n'),
  );
  assert.ok(
    !errors.some((error) => error.includes('@version-data')),
    errors.join('\n'),
  );
  assert.ok(
    errors.some(
      (error) => error.includes('./escape') && error.includes('escapes'),
    ),
  );
  symlinkSync(
    path.join(cwd, 'docs/data.ts'),
    path.join(cwd, 'src/components/escape.ts'),
  );
  assert.throws(() => runtimeSourceCorpus(cwd, contracts), /runtime unit/);
  rmSync(path.join(cwd, 'src/components/escape.ts'));
  write('src/components/a.ts', `import('../' + name);`);
  assert.throws(
    () => runtimeSourceCorpus(cwd, contracts),
    /computed module requests/,
  );
  for (const content of [
    `require.resolve('./hidden');`,
    `require["resolve"]('./hidden');`,
    `import.meta["glob"]('./*.ts');`,
  ]) {
    write('src/components/a.ts', content);
    assert.throws(
      () => runtimeSourceCorpus(cwd, contracts),
      /indirect module lookup/,
    );
  }
});

test('local runtime and TypeScript must agree; unknown owners and dangling links fail', async (t) => {
  const { cwd, write } = fixture(t);
  const contracts = await loadContracts();
  write('src/components/a.ts', `import './b';`);
  write('src/components/b.ts', 'export {};');
  write('src/components/c.ts', 'export {};');
  const runtime: Runtime = {
    explicitAliases: {},
    close: async () => {},
    environments: [
      {
        name: 'web',
        aliases: {},
        resolve: async () => path.join(cwd, 'src/components/c.ts'),
      },
    ],
  };
  const errors = await checkRuntimeBoundaries(
    cwd,
    contracts,
    runtimeSourceCorpus(cwd, contracts),
    runtime,
    ['src', 'theme'],
  );
  assert.ok(errors.some((error) => error.includes('different local modules')));
  write('src/unregistered/a.ts', 'export {};');
  assert.throws(
    () => runtimeSourceCorpus(cwd, contracts),
    /no OSS runtime source area/,
  );
  rmSync(path.join(cwd, 'src/unregistered'), { recursive: true });
  symlinkSync(
    path.join(cwd, 'missing'),
    path.join(cwd, 'src/components/missing.ts'),
  );
  assert.throws(
    () => runtimeSourceCorpus(cwd, contracts),
    /missing source target/,
  );
  symlinkSync(path.join(cwd, 'absent'), path.join(cwd, 'docs'));
  assert.throws(() => sourceFiles(cwd, ['docs']), /missing source target/);
  assert.throws(() => checkSourcePlacement(cwd), /missing source target/);
});

test('stylesheet parsing covers comments, partials, multiple imports and unsupported computed requests', (t) => {
  const { cwd, write } = fixture(t);
  const requests = stylesheetImports(
    'theme/index.scss',
    `// @use '../src/ignored';
    @use './palette' as p;
    @forward "./common";
    @import "./a.scss", url("./b.css") screen;
    @use 'sass:color';
    @use '~@mdn/minimalist/sass/mixins/utils' as *;`,
  );
  assert.deepEqual(
    requests.map((entry) => entry.specifier),
    [
      './palette',
      './common',
      './a.scss',
      './b.css',
      'sass:color',
      '~@mdn/minimalist/sass/mixins/utils',
    ],
  );
  assert.equal(
    stylesheetImports('theme/a.less', '@import (reference) "./b.less";')[0]
      ?.specifier,
    './b.less',
  );
  for (const file of ['theme/a.css', 'theme/a.scss']) {
    const css = stylesheetImports(
      file,
      '@IMPORT url("./theme.css") screen, print;\n@import "./palette.css" screen, print;',
    );
    assert.deepEqual(
      css.map(({ specifier, styleResolution }) => [specifier, styleResolution]),
      [
        ['./theme.css', 'css'],
        ['./palette.css', 'css'],
      ],
    );
  }
  assert.deepEqual(
    stylesheetImports(
      'theme/a.scss',
      '@use "./palette.css"; @import "./palette.css";',
    ).map((entry) => entry.styleResolution),
    ['sass', 'css'],
  );
  assert.deepEqual(stylesheetImports('theme/a.scss', '@USE "./ignored";'), []);
  assert.deepEqual(
    stylesheetImports('theme/a.less', '@IMPORT "./ignored";'),
    [],
  );
  write('theme/_palette.css', '.palette {}');
  write('theme/_plain.less', '.plain {}');
  assert.equal(
    localStylesheet(cwd, 'theme/a.scss', './palette.css', 'css'),
    undefined,
  );
  assert.equal(
    localStylesheet(cwd, 'theme/a.scss', './palette.css', 'sass'),
    path.join(cwd, 'theme/_palette.css'),
  );
  assert.equal(localStylesheet(cwd, 'theme/a.less', './plain'), undefined);
  rmSync(path.join(cwd, 'theme/_palette.css'));
  write('theme/_palette.scss', '$x: red;');
  assert.equal(
    localStylesheet(cwd, 'theme/index.scss', './palette'),
    path.join(cwd, 'theme/_palette.scss'),
  );
  write('theme/palette.scss', '$x: blue;');
  assert.throws(
    () => localStylesheet(cwd, 'theme/index.scss', './palette'),
    /ambiguous/,
  );
  assert.throws(
    () => stylesheetImports('theme/a.scss', '@use "./#{$name}";'),
    /literal/,
  );
  assert.throws(
    () =>
      stylesheetImports('theme/a.less', '@import (optional) "@{name}.less";'),
    /literal/,
  );
  assert.equal(
    localStylesheet(cwd, 'theme/index.scss', './missing'),
    undefined,
  );
  write('theme/palette.dark/_index.scss', '$x: red;');
  assert.equal(
    localStylesheet(cwd, 'theme/index.scss', './palette.dark'),
    path.join(cwd, 'theme/palette.dark/_index.scss'),
  );
});

test('ignored public assets cannot become a component source through documents', (t) => {
  const { cwd, write } = fixture(t);
  write('.gitignore', 'docs/public/\n');
  write('docs/public/view.tsx', 'export default () => <div />;');
  write('docs/page.mdx', 'import View from "./public/view";\n\n<View />');
  assert.ok(
    checkSourcePlacement(cwd).errors.some((error) =>
      error.includes('public assets as modules'),
    ),
  );
  write('docs/page.mdx', '```tsx\nimport View from "./public/view";\n```');
  assert.deepEqual(checkSourcePlacement(cwd).errors, []);
});

test('stylesheet edges enforce unit and physical boundaries, including missing partials', async (t) => {
  const { cwd, write } = fixture(t);
  const contracts = await loadContracts();
  write('src/styles/base.scss', '.base {}');
  write('theme/local.scss', '.local {}');
  write('theme/index.scss', '@use "./local";');
  const runtime: Runtime = {
    explicitAliases: {},
    close: async () => {},
    environments: [
      { name: 'web', aliases: {}, resolve: async () => undefined },
    ],
  };
  const run = () =>
    checkRuntimeBoundaries(
      cwd,
      contracts,
      runtimeSourceCorpus(cwd, contracts),
      runtime,
      ['src', 'theme'],
    );
  assert.deepEqual(await run(), []);
  write(
    'theme/index.scss',
    '@use "../src/styles/base"; @use "missing"; @use "linked";',
  );
  // Capture requests before the symlink is installed, then exercise evaluator
  // target checks independently from the scanner's whole-file unit check.
  const corpus = runtimeSourceCorpus(cwd, contracts);
  symlinkSync(
    path.join(cwd, 'src/styles/base.scss'),
    path.join(cwd, 'theme/_linked.scss'),
  );
  const errors = await checkRuntimeBoundaries(cwd, contracts, corpus, runtime, [
    'src',
    'theme',
  ]);
  assert.ok(
    errors.some(
      (error) => error.includes('../src/styles/base') && error.includes('unit'),
    ),
  );
  assert.ok(
    errors.some(
      (error) =>
        error.includes('missing') && error.includes('does not resolve'),
    ),
  );
  assert.ok(
    errors.some(
      (error) => error.includes('linked') && error.includes('escapes'),
    ),
  );
  assert.throws(() => runtimeSourceCorpus(cwd, contracts), /runtime unit/);
  rmSync(path.join(cwd, 'theme/_linked.scss'));
  // Preserve directive metadata through corpus adaptation and evaluation.
  write('theme/_palette.css', '.palette {}');
  write('theme/index.scss', '@use "./palette.css";');
  assert.deepEqual(await run(), []);
  write('theme/index.scss', '@import "./palette.css";');
  assert.ok((await run()).some((error) => error.includes('./palette.css')));
  write('theme/_palette.dark.scss', '$x: red;');
  write(
    'theme/index.scss',
    '@use "./palette.dark"; @import url("HTTPS://example.com/Theme.css?X=Y");',
  );
  assert.deepEqual(await run(), []);
  write(
    'package.json',
    JSON.stringify({
      private: true,
      devDependencies: { 'declared-style': '*' },
    }),
  );
  write(
    'node_modules/installed-style/package.json',
    '{"name":"installed-style"}',
  );
  write('theme/_path.scss', '$x: red;');
  write(
    'theme/index.scss',
    '@use "path"; @use "declared-style/mixins"; @use "installed-style/theme"; @use "~installed-style/theme"; @use "installed-style/../local"; @use "sass:color"; @import "//example.com/theme.css";',
  );
  assert.deepEqual(await run(), []);
  for (const request of [
    'missing',
    'node:path',
    '~@lynx/mixins',
    '~./local',
    '~installed-style/../local',
    'installed-style/../../local',
    'installed-style!loader',
  ]) {
    write('theme/index.scss', `@use "${request}";`);
    assert.ok(
      (await run()).some((error) => error.includes(request)),
      request,
    );
  }
  write('theme/index.scss', '@use "path";');
  rmSync(path.join(cwd, 'theme/_path.scss'));
  assert.ok((await run()).some((error) => error.includes('path')));
});

test('runtime discovery checks every file before dependency and extension filtering', async (t) => {
  const { cwd, write } = fixture(t);
  const contracts = await loadContracts();
  for (const [name, content] of [
    ['empty.ts', 'export {};'],
    ['builtin.ts', 'import "node:path";'],
    ['asset.svg', '<svg />'],
  ]) {
    write(`theme/${name}`, content!);
    mkdirSync(path.join(cwd, 'src/components'), { recursive: true });
    symlinkSync(
      path.join(cwd, 'theme', name!),
      path.join(cwd, 'src/components', name!),
    );
    assert.throws(
      () => runtimeSourceCorpus(cwd, contracts),
      /runtime unit/,
      name,
    );
    rmSync(path.join(cwd, 'src/components', name!));
    symlinkSync(
      path.join(cwd, 'theme', name!),
      path.join(cwd, 'theme', `linked-${name}`),
    );
    assert.doesNotThrow(() => runtimeSourceCorpus(cwd, contracts));
  }
});

test('declaration reexports resolve types without executable requests', async (t) => {
  const { cwd, write } = fixture(t);
  const contracts = await loadContracts();
  write('src/components/types.d.ts', 'export interface Demo {}');
  write('src/components/index.d.ts', 'export { Demo } from "./types";');
  let calls = 0;
  const runtime: Runtime = {
    explicitAliases: {},
    close: async () => {},
    environments: [
      {
        name: 'web',
        aliases: {},
        resolve: async () => {
          calls++;
          return undefined;
        },
      },
    ],
  };
  const run = () =>
    checkRuntimeBoundaries(
      cwd,
      contracts,
      runtimeSourceCorpus(cwd, contracts),
      runtime,
      ['src', 'theme'],
    );
  assert.deepEqual(await run(), []);
  assert.equal(calls, 0);
  write('src/components/index.d.ts', 'export { Demo } from "./missing";');
  assert.ok((await run()).some((error) => error.includes('./missing')));
  write('theme/types.d.ts', 'export interface Demo {}');
  write(
    'src/components/index.d.ts',
    'export { Demo } from "../../theme/types";',
  );
  assert.ok((await run()).some((error) => error.includes('unit')));
  write('src/components/index.d.ts', 'export { Demo } from "./types";');
  write('src/components/index.ts', 'export { Demo } from "./types";');
  assert.ok((await run()).some((error) => error.includes('./types')));
  assert.ok(calls > 0);
});
