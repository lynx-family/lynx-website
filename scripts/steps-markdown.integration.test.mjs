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

import { fromMarkdown } from 'mdast-util-from-markdown';
import matter from 'gray-matter';

const root = fileURLToPath(new URL('..', import.meta.url));
const text = (node) => node.value ?? (node.children ?? []).map(text).join('');

test(
  'Steps numbers exported headings while preserving content hierarchy',
  { timeout: 120_000 },
  async (t) => {
    const fixture = await mkdtemp(path.join(os.tmpdir(), 'steps-markdown-'));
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
      'rspress.config.mts',
      `
    import { pluginSass } from '@rsbuild/plugin-sass';
    export default {
      root: 'docs', outDir: 'build', base: '/test/', title: 'Steps fixture',
      llms: true, route: { cleanUrls: true },
      builderConfig: {
        plugins: [pluginSass()],
        performance: { printFileSize: false, buildCache: false }
      }
    };
  `,
    );
    await write(
      'theme/index.tsx',
      `
    export * from '@rspress/core/theme-original';
    export { Steps } from ${JSON.stringify(path.join(root, 'theme/Steps.tsx'))};
    import ${JSON.stringify(path.join(root, 'theme/steps.scss'))};
  `,
    );
    await write(
      'shared/procedure.mdx',
      `
import { Steps } from '@theme';

<Steps>

### Imported procedure

Imported body.

</Steps>
`,
    );
    const groups = [2, 3, 4, 5, 6]
      .map(
        (depth) => `
<Steps>

${'#'.repeat(depth)} Level ${depth} first

Body at level ${depth}.

${depth < 6 ? `${'#'.repeat(depth + 1)} Level ${depth} detail\n\nDetail body.` : ''}

${'#'.repeat(depth)} Level ${depth} second

</Steps>
`,
      )
      .join('\n');
    await write(
      'docs/index.mdx',
      `---
title: Steps export
---
import { Steps } from '@theme';
import Procedure from '../shared/procedure.mdx';

# Steps export

<Steps>

### Parent first {#install-target}

Parent body.

#### Ordinary subsection

\`\`\`md
## This is code
### Still code
\`\`\`

> ## Quoted heading

- List body

  ## List heading

<Steps>

#### Nested first

##### Nested detail

<Steps>

##### Deep first

</Steps>

#### Nested second

</Steps>

### <span>Parent</span> second

<Steps>

#### Nested reset

</Steps>

</Steps>

## Outside

<Steps>

<h4 id="jsx-first">JSX first</h4>
<h5>JSX detail</h5>
<h4 id="jsx-second">JSX second</h4>

</Steps>

<Steps>

Body only.

</Steps>

<Procedure />

${groups}
`,
    );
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
    assert.equal(
      result.status,
      0,
      `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`,
    );

    const html = await readFile(path.join(fixture, 'build/index.html'), 'utf8');
    // Numbering must not change explicit or generated fragment targets.
    for (const [level, id] of [
      [3, 'install-target'],
      [4, 'ordinary-subsection'],
      [4, 'nested-first'],
      [5, 'deep-first'],
      [4, 'jsx-first'],
    ]) {
      assert.match(html, new RegExp(`<h${level}\\b[^>]*\\sid="${id}"`));
    }

    const markdown = await readFile(
      path.join(fixture, 'build/index.md'),
      'utf8',
    );
    const full = await readFile(
      path.join(fixture, 'build/llms-full.txt'),
      'utf8',
    );
    assert.ok(
      full.includes(markdown.trim()),
      'llms-full includes the same numbered page',
    );
    const tree = fromMarkdown(matter(markdown).content);
    const outline = tree.children
      .filter((node) => node.type === 'heading' || node.type === 'paragraph')
      .map((node) =>
        node.type === 'heading' ? [node.depth, text(node)] : text(node),
      );
    assert.deepEqual(outline, [
      [1, 'Steps export'],
      [3, '1. Parent first {#install-target}'],
      'Parent body.',
      [4, 'Ordinary subsection'],
      [4, '1.1. Nested first'],
      [5, 'Nested detail'],
      [5, '1.1.1. Deep first'],
      [4, '1.2. Nested second'],
      [3, '2. Parent second'],
      [4, '2.1. Nested reset'],
      [2, 'Outside'],
      [4, '1. JSX first'],
      [5, 'JSX detail'],
      [4, '2. JSX second'],
      'Body only.',
      [3, '1. Imported procedure'],
      'Imported body.',
      ...[2, 3, 4, 5, 6].flatMap((depth) => [
        [depth, `1. Level ${depth} first`],
        `Body at level ${depth}.`,
        ...(depth < 6
          ? [[depth + 1, `Level ${depth} detail`], 'Detail body.']
          : []),
        [depth, `2. Level ${depth} second`],
      ]),
    ]);
    assert.deepEqual(
      tree.children
        .filter((node) => node.type === 'code')
        .map((node) => [node.lang, node.value]),
      [['md', '## This is code\n### Still code']],
      'Code content remains code, regardless of fence spelling',
    );
    const quote = tree.children.find(
      (node) =>
        node.type === 'blockquote' && text(node).includes('Quoted heading'),
    );
    assert.deepEqual(
      quote?.children
        .filter((node) => node.type === 'heading')
        .map((node) => [node.depth, text(node)]),
      [[2, 'Quoted heading']],
      'Quoted headings remain inside their quote and unnumbered',
    );
    const list = tree.children.find(
      (node) => node.type === 'list' && text(node).includes('List heading'),
    );
    assert.deepEqual(
      list?.children.flatMap((item) =>
        item.children
          .filter((node) => node.type === 'heading')
          .map((node) => [node.depth, text(node)]),
      ),
      [[2, 'List heading']],
      'List headings remain inside their item and unnumbered',
    );
  },
);
