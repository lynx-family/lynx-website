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
  'Steps preserves hierarchy in HTML and numbers exported headings',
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

### Parent first {#parent-first}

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
    await write('build.log', `${result.stdout ?? ''}\n${result.stderr ?? ''}`);
    assert.equal(
      result.status,
      0,
      `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`,
    );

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
    const headings = fromMarkdown(matter(markdown).content)
      .children.filter((node) => node.type === 'heading')
      .map((node) => [node.depth, text(node)]);
    assert.deepEqual(headings, [
      [1, 'Steps export'],
      [3, '1. Parent first {#parent-first}'],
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
      [3, '1. Imported procedure'],
      ...[2, 3, 4, 5, 6].flatMap((depth) => [
        [depth, `1. Level ${depth} first`],
        ...(depth < 6 ? [[depth + 1, `Level ${depth} detail`]] : []),
        [depth, `2. Level ${depth} second`],
      ]),
    ]);
    assert.match(markdown, /```md\n## This is code\n### Still code\n```/);
    assert.match(markdown, /> ## Quoted heading/);
    assert.match(markdown, /  ## List heading/);
    assert.match(markdown, /Body only\./);
    assert.match(markdown, /Imported body\./);
    const html = await readFile(path.join(fixture, 'build/index.html'), 'utf8');
    assert.match(
      html,
      /<h3[^>]* id="parent-first"><a[^>]*>#<\/a>Parent first<\/h3>/,
    );
    assert.match(html, /<h4 id="jsx-first">JSX first<\/h4>/);
    assert.ok(
      !html.includes('1.1. Nested first'),
      'HTML numbering remains CSS-owned',
    );
    assert.ok(
      html.includes('rp-steps'),
      'HTML keeps the original Steps wrapper',
    );
  },
);
