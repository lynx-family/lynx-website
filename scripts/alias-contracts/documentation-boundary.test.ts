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
import test from 'node:test';
import { findSourceBoundaryImports } from '../ci/check-doc-import-boundaries.mjs';
import {
  documentationBoundaryFixtures,
  invalidDocumentationFixtures,
} from '../ci/doc-import-boundary-fixtures.mjs';
import { checkImportPolicy, compareBaseline } from './check-import-policy.js';
import { loadContracts } from './check-registry.js';
import { runtimeSourceCorpus } from './check-runtime-boundaries.js';
import {
  canonical,
  discoverCorpus,
  parseImports,
  type ImportRecord,
} from './corpus.js';
import {
  documentationDependencies,
  findDocumentationBoundaryImports,
} from './boundary.js';
import { createRuntime, type Runtime } from './runtime.js';
import { checkRuntimeBoundaries } from './runtime-boundaries.js';

const occurrences = (
  entries: readonly { file: string; line: number; specifier: string }[],
) =>
  entries
    .map(({ file, line, specifier }) => ({ file, line, specifier }))
    .sort((left, right) =>
      JSON.stringify(left).localeCompare(JSON.stringify(right), 'en'),
    );

// Missing generated targets model an install with lifecycle scripts disabled.
// Three environments must still produce only one finding per syntax occurrence.
const unresolvedRuntime: Runtime = {
  explicitAliases: {},
  environments: ['web', 'node', 'node_md'].map((name) => ({
    name,
    aliases: {},
    resolve: async () => undefined,
  })),
  close: async () => {},
};

const documentRecords = (file: string, content: string): ImportRecord[] =>
  parseImports(file, content).map((record) => ({
    ...record,
    importer: file,
    sourceArea: 'website-locale-docs',
    owner: 'lynx-website',
    role: 'authoritative',
    boundary: 'documentation',
  }));

test('Gate 3 preserves frozen Documentation Imports acceptance', async (t) => {
  mkdirSync(path.join(process.cwd(), 'node_modules/.cache'), {
    recursive: true,
  });
  const cwd = mkdtempSync(
    path.join(process.cwd(), 'node_modules/.cache/boundary-parity-'),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(path.join(cwd, 'tsconfig.json'), '{}');
  const contracts = await loadContracts();
  for (const fixture of documentationBoundaryFixtures)
    await t.test(fixture.name, async () => {
      const entry = occurrences(
        findSourceBoundaryImports(fixture.file, fixture.content),
      );
      assert.deepEqual(
        entry,
        occurrences(fixture.expected),
        'frozen acceptance',
      );
      const findings = await checkImportPolicy(
        cwd,
        contracts,
        documentRecords(fixture.file, fixture.content),
        unresolvedRuntime,
      );
      const boundary = findings.filter(
        (finding) => finding.rule === 'relative-boundary',
      );
      assert.deepEqual(occurrences(boundary), entry, 'Gate 3 parity');
      assert.ok(boundary.every((finding) => !finding.baselinable));
      assert.equal(compareBaseline(boundary, []).length, 0);
      // compareBaseline manages migration debt only; the CLI separately rejects
      // every non-baselinable finding. No baseline can admit this rule.
      assert.throws(() =>
        compareBaseline(boundary, [
          {
            rule: 'relative-boundary',
            file: fixture.file,
            specifier: './forbidden',
            count: 1,
          },
        ]),
      );
    });
  for (const fixture of invalidDocumentationFixtures)
    await t.test(fixture.name, () => {
      const onError = (error: unknown) => {
        assert.equal((error as { line: number }).line, fixture.line);
        return true;
      };
      assert.throws(
        () => findSourceBoundaryImports(fixture.file, fixture.content),
        onError,
      );
      assert.throws(
        () => documentRecords(fixture.file, fixture.content),
        onError,
      );
    });
});

test('the documentation entry also rejects Gate 3 literal CommonJS boundary imports', async () => {
  const importer = 'docs/en/page.mdx';
  const content = "export const lazy = () => require('../../src/missing.ts');";
  assert.deepEqual(occurrences(findSourceBoundaryImports(importer, content)), [
    { file: importer, line: 1, specifier: '../../src/missing.ts' },
  ]);
});

test('documentation local lookup follows ESM and Node order without prepare or execution', (t) => {
  mkdirSync('node_modules/.cache', { recursive: true });
  const cwd = mkdtempSync(
    path.resolve('node_modules/.cache/documentation-local-'),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file: string) => {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), 'throw new Error("must not execute");');
  };
  write('src/components/value.ts');
  write('src/components/value.js');
  write('docs/en/select.ts');
  write('docs/en/folder/local.ts');
  write('docs/en/preferred.mjs');
  write('docs/en/inverse.ts');
  write('docs/en/preferred-folder/index.mjs');
  symlinkSync(
    path.join(cwd, 'src/components/value.ts'),
    path.join(cwd, 'docs/en/linked.ts'),
  );
  symlinkSync(
    path.join(cwd, 'src/components/value.ts'),
    path.join(cwd, 'docs/en/folder/index.ts'),
  );
  symlinkSync(
    path.join(cwd, 'src/components/value.js'),
    path.join(cwd, 'docs/en/select.js'),
  );
  for (const file of [
    'preferred.ts',
    'inverse.mjs',
    'preferred-folder/index.ts',
    'fallback.ts',
    'jsx-fallback.tsx',
  ])
    symlinkSync(
      path.join(cwd, 'src/components/value.ts'),
      path.join(cwd, 'docs/en', file),
    );
  writeFileSync(
    path.join(cwd, 'docs/en/package.json'),
    JSON.stringify({ main: './select.js' }),
  );
  writeFileSync(
    path.join(cwd, 'docs/package.json'),
    JSON.stringify({ main: '../src/components/value.js' }),
  );
  const file = 'docs/en/page.mdx';
  for (const [content, count] of [
    ['import X from "./linked";', 1],
    ['import X from "./folder";', 1],
    ['import X from "./select";', 0],
    ['export const x = require("./select");', 1],
    ['export const x = require(".");', 1],
    ['export const x = require("..");', 1],
    ['import X from "./preferred";', 0],
    ['import X from "./inverse";', 1],
    ['import X from "./preferred-folder";', 0],
    ['import X from "./fallback.js";', 1],
    ['import X from "./jsx-fallback.jsx";', 1],
    ['import X from "./missing";', 0],
  ] as const) {
    assert.equal(
      findDocumentationBoundaryImports(cwd, file, content).length,
      count,
      content,
    );
  }
});

test('documentation local lookup matches audited Rspress web and SSG resolvers', async (t) => {
  const repository = process.cwd();
  mkdirSync('node_modules/.cache', { recursive: true });
  const cwd = mkdtempSync(
    path.resolve('node_modules/.cache/documentation-resolver-audit-'),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file: string, content: string) => {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), content);
  };
  symlinkSync(
    path.join(repository, 'node_modules'),
    path.join(cwd, 'node_modules'),
  );
  write(
    'package.json',
    JSON.stringify({
      type: 'module',
      imports: {
        '#cross': './src/components/value.ts',
        '#same': './theme/index.ts',
      },
    }),
  );
  write(
    'tsconfig.json',
    JSON.stringify({ compilerOptions: { moduleResolution: 'bundler' } }),
  );
  write('theme/index.ts', 'export {};');
  write('theme/menu.ts', 'import "#cross"; import "#same";');
  write('docs/en/page.mdx', '# Fixture');
  // Each row specifies the winner and competing files. No site corpus or
  // checked module is executed: only the installed compiler's resolver runs.
  const cases = [
    ['./preferred', 'preferred.mjs', 'preferred.ts'],
    ['./documents', 'documents.mdx', 'documents.md', 'documents.ts'],
    ['./markdown', 'markdown.md', 'markdown.ts'],
    ['./scripts', 'scripts.ts', 'scripts.tsx', 'scripts.js'],
    ['./tsx', 'tsx.tsx', 'tsx.js'],
    ['./javascript', 'javascript.js', 'javascript.jsx'],
    ['./json', 'json.jsx', 'json.json'],
    ['./folder', 'folder/index.mjs', 'folder/index.ts'],
    ['./fallback.js', 'fallback.ts', 'fallback.tsx'],
    ['./fallback-only.js', 'fallback-only.tsx'],
    ['./jsx-fallback.jsx', 'jsx-fallback.tsx'],
    ['./existing.js', 'existing.js', 'existing.ts'],
    ['./missing'],
  ] as const;
  for (const [, ...files] of cases)
    for (const file of files)
      write(`docs/en/${file}`, 'throw new Error("must not execute");');
  write('src/components/value.cjs', 'throw new Error("must not execute");');
  write(
    'docs/package.json',
    JSON.stringify({ main: '../src/components/value.cjs' }),
  );
  write('theme/value.cjs', 'throw new Error("must not execute");');
  write('src/package.json', JSON.stringify({ main: '../theme/value.cjs' }));
  write('src/components/from-root.ts', 'require("..");');
  write('src/components/value.ts', 'export const value = 1;');
  write('src/components/value.mdx', '# Executable module');
  write('src/components/importer.ts', 'import "./value";');
  write('src/components/active-theme.ts', 'import "@rspress/core/theme";');
  const runtime = await createRuntime(cwd, {
    root: path.join(cwd, 'docs'),
    themeDir: path.join(cwd, 'theme'),
    mediumZoom: false,
    ssg: true,
    llms: true,
    builderConfig: { performance: { buildCache: false } },
  });
  try {
    assert.deepEqual(runtime.environments.map(({ name }) => name).sort(), [
      'node',
      'node_md',
      'web',
    ]);
    const importer = 'docs/en/page.mdx';
    for (const [request, winner] of cases) {
      const expected = winner && path.join(cwd, 'docs/en', winner);
      const dependencies = documentationDependencies(
        cwd,
        importer,
        `import Value from "${request}";`,
      );
      assert.equal(dependencies.length, 1);
      assert.equal(dependencies[0]!.specifier, request);
      assert.equal(dependencies[0]!.resolved, expected, request);
      for (const environment of runtime.environments) {
        const target = await environment.resolve(importer, request);
        assert.equal(
          target && canonical(target),
          expected && canonical(expected),
          `${environment.name}: ${request}`,
        );
      }
    }
    const contracts = await loadContracts();
    const documentationErrors = await checkImportPolicy(
      cwd,
      contracts,
      documentRecords(importer, 'export const data = require("..");'),
      runtime,
    );
    assert.ok(
      documentationErrors.some((error) => error.rule === 'relative-boundary'),
    );
    const runtimeErrors = await checkRuntimeBoundaries(
      cwd,
      contracts,
      runtimeSourceCorpus(cwd, contracts),
      runtime,
      ['src', 'theme'],
    );
    for (const name of [
      'typescript',
      ...runtime.environments.map((e) => e.name),
    ])
      assert.ok(
        runtimeErrors.some((error) =>
          error.includes(`#cross: [${name}] cross-unit dependency`),
        ),
        runtimeErrors.join('\n'),
      );
    assert.ok(!runtimeErrors.some((error) => error.includes('#same')));
    assert.ok(
      !runtimeErrors.some((error) => error.includes('active-theme.ts')),
    );
    assert.ok(
      runtimeErrors.some(
        (error) =>
          error.includes('from-root.ts') &&
          error.includes('escapes its runtime unit'),
      ),
    );
    assert.ok(
      runtimeErrors.some(
        (error) =>
          error.includes('importer.ts') &&
          error.includes('different local modules'),
      ),
    );
  } finally {
    await runtime.close();
  }
});

test('portable relative boundaries retain lexical and physical evidence', async (t) => {
  mkdirSync(path.join(process.cwd(), 'node_modules/.cache'), {
    recursive: true,
  });
  const cwd = mkdtempSync(
    path.join(process.cwd(), 'node_modules/.cache/boundary-paths-'),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file: string) => {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), '');
  };
  writeFileSync(path.join(cwd, 'tsconfig.json'), '{}');
  for (const file of [
    'docs/en/local.ts',
    'src/components/existing.ts',
    'content/page.mdx',
    'implementation/entry.ts',
  ])
    write(file);
  symlinkSync('../../src', path.join(cwd, 'docs/en/runtime'));
  symlinkSync('../../theme', path.join(cwd, 'docs/en/unprepared-runtime'));
  symlinkSync('cycle', path.join(cwd, 'docs/en/cycle'));
  symlinkSync('../../docs/en', path.join(cwd, 'src/components/documents'));
  symlinkSync('../implementation', path.join(cwd, 'content/runtime'));
  symlinkSync('implementation', path.join(cwd, 'mounted-runtime'));
  const contracts = await loadContracts();
  contracts.sourceAreas = [
    ...contracts.sourceAreas,
    {
      id: 'consumer-content',
      root: 'content',
      owner: 'consumer',
      role: 'authoritative',
      boundary: 'documentation',
    },
    {
      id: 'consumer-runtime',
      root: 'mounted-runtime',
      owner: 'consumer',
      role: 'mounted',
      boundary: 'runtime',
      origins: [{ repository: 'fixture', root: 'implementation' }],
    },
  ];
  const cases = [
    {
      file: 'docs/en/page.mdx',
      specifier: './runtime/components/missing.ts?raw',
      count: 1,
    },
    {
      file: 'docs/en/page.mdx',
      specifier: './unprepared-runtime/missing.ts?raw',
      count: 1,
    },
    {
      file: 'docs/en/page.mdx',
      specifier: './runtime/components/existing.ts#example',
      count: 1,
    },
    { file: 'docs/en/page.mdx', specifier: './local.ts?raw#example', count: 0 },
    {
      file: 'docs/en/page.mdx',
      specifier: '../../src/components/documents/local.ts',
      count: 1,
    },
    // A resolver redirection cannot waive the old lexical boundary.
    {
      file: 'docs/en/page.mdx',
      specifier: '../../theme/missing.ts?raw',
      count: 1,
      resolved: 'docs/en/local.ts',
    },
    {
      file: 'docs/en/page.mdx',
      specifier: './local',
      count: 1,
      resolved: 'src/components/existing.ts?raw#example',
    },
    {
      file: 'docs/en/page.mdx',
      specifier: './local',
      count: 1,
      resolved: 'src/components/existing.ts#example',
    },
    {
      file: 'content/page.mdx',
      specifier: './runtime/missing.ts?raw',
      count: 1,
    },
    {
      file: 'content/page.mdx',
      specifier: '../implementation/missing/deep.ts#example',
      count: 1,
    },
    { file: 'content/page.mdx', specifier: '../mounted-runtime', count: 1 },
    {
      file: 'implementation/entry.ts',
      specifier: '../content/missing.mdx#example',
      count: 1,
      boundary: 'runtime' as const,
    },
    { file: 'content/page.mdx', specifier: './missing.mdx?raw', count: 0 },
    {
      file: 'content/page.mdx',
      specifier: '../implementation-extra/entry.ts',
      count: 0,
    },
  ];
  for (const fixture of cases)
    await t.test(
      `${fixture.file}: ${fixture.specifier} -> ${fixture.resolved ?? 'unresolved'}`,
      async () => {
        const runtime: Runtime = {
          ...unresolvedRuntime,
          environments: unresolvedRuntime.environments.map((environment) => ({
            ...environment,
            resolve: async () =>
              fixture.resolved ? path.join(cwd, fixture.resolved) : undefined,
          })),
        };
        const record: ImportRecord = {
          importer: fixture.file,
          sourceArea: 'fixture',
          owner: 'consumer',
          boundary: fixture.boundary ?? 'documentation',
          role: 'authoritative',
          specifier: fixture.specifier,
          kind: 'import',
          line: 7,
          bindings: [],
        };
        const boundary = (
          await checkImportPolicy(cwd, contracts, [record], runtime)
        ).filter((finding) => finding.rule === 'relative-boundary');
        assert.equal(boundary.length, fixture.count);
        if (fixture.count)
          assert.deepEqual(occurrences(boundary), [
            {
              file: fixture.file,
              line: 7,
              specifier: fixture.specifier,
            },
          ]);
      },
    );
  await t.test('cyclic links fail instead of silently passing', async () => {
    await assert.rejects(
      checkImportPolicy(
        cwd,
        contracts,
        documentRecords(
          'docs/en/page.mdx',
          "import X from './cycle/missing.ts';",
        ),
        unresolvedRuntime,
      ),
      /ELOOP|Cyclic source symlink/,
    );
  });
});

test('discovered documentation mounts retain policy and canonical ownership once', async (t) => {
  for (const layout of [
    'file',
    'directory',
    'earlier-runtime-mount',
  ] as const) {
    await t.test(layout, async () => {
      const cwd = mkdtempSync(
        path.join(process.cwd(), 'node_modules/.cache/boundary-mounts-'),
      );
      t.after(() => rmSync(cwd, { recursive: true, force: true }));
      execFileSync('git', ['init', '--quiet', cwd]);
      const write = (file: string, content: string) => {
        mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
        writeFileSync(path.join(cwd, file), content);
      };
      write('tsconfig.json', '{}');
      const content = `import '../../src/components/missing.ts?raw#fragment';
import '@/private';
import '@assets/icon.svg';`;
      write('src/components/page.mdx', content);
      mkdirSync(path.join(cwd, 'docs/en'), { recursive: true });
      if (layout === 'file')
        symlinkSync(
          '../../src/components/page.mdx',
          path.join(cwd, 'docs/en/page.mdx'),
        );
      else {
        rmSync(path.join(cwd, 'docs/en'), { recursive: true });
        symlinkSync('../src/components', path.join(cwd, 'docs/en'));
      }
      const contracts = await loadContracts();
      if (layout === 'earlier-runtime-mount') {
        symlinkSync('src/components', path.join(cwd, 'aaa-runtime'));
        contracts.sourceAreas = [
          ...contracts.sourceAreas,
          {
            id: 'earlier-runtime',
            root: 'aaa-runtime',
            owner: 'lynx-website',
            role: 'mounted',
            boundary: 'runtime',
            origins: [{ repository: 'fixture', root: 'src/components' }],
          },
        ];
      }
      const corpus = discoverCorpus(cwd, contracts, { sections: [] });
      assert.equal(
        corpus.length,
        3,
        'one physical syntax occurrence per import',
      );
      assert.ok(corpus.every((record) => record.owner === 'lynx-website'));
      assert.ok(corpus.every((record) => record.boundary === 'runtime'));
      const findings = await checkImportPolicy(
        cwd,
        contracts,
        corpus,
        unresolvedRuntime,
      );
      const boundary = findings.filter(
        (entry) => entry.rule === 'relative-boundary',
      );
      const adapter = findDocumentationBoundaryImports(
        cwd,
        'docs/en/page.mdx',
        content,
      );
      assert.deepEqual(occurrences(boundary), occurrences(adapter));
      for (const rule of ['document-private', 'document-assets'])
        assert.equal(
          findings.filter((entry) => entry.rule === rule).length,
          1,
          rule,
        );
      assert.ok(boundary.every((entry) => !entry.baselinable));
      write('sharedDocs/local.mdx', '# Local');
      const redirected: Runtime = {
        ...unresolvedRuntime,
        environments: unresolvedRuntime.environments.map((environment) => ({
          ...environment,
          resolve: async () => path.join(cwd, 'sharedDocs/local.mdx'),
        })),
      };
      assert.equal(
        (
          await checkImportPolicy(
            cwd,
            contracts,
            [{ ...corpus[0]!, specifier: './local.mdx' }],
            redirected,
          )
        ).filter((entry) => entry.rule === 'relative-boundary').length,
        1,
        'the canonical runtime boundary also remains enforced',
      );
    });
  }
});
