import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { loadScopedSnapshot } from '@lynx-js/lynx-doc-transform/snapshots';

async function fixture(t) {
  const directory = await realpath(
    await mkdtemp(path.join(os.tmpdir(), 'scoped-snapshot-')),
  );
  t.after(() => rm(directory, { recursive: true, force: true }));
  const write = async (file, text) => {
    const target = path.join(directory, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, text);
  };
  const manifest = {
    scope: 'native-setup',
    snapshot: 'legacy',
    appliesTo: { lynx: 'example applicability; not a supported selection' },
    content: './content',
    bindings: './content/bindings.json',
    entries: {
      '/history/setup': 'setup.mdx',
      '/history/connect': 'connect.md',
    },
    sharedRoutes: ['/reference'],
  };
  const manifestFile = path.join(directory, 'snapshot.json');
  await write('content/bindings.json', '{"LYNX_VERSION":"3.0.0"}');
  await write(
    'content/setup.mdx',
    'import Fragment from "./fragment.mdx";\n\n# Setup\n\n<Fragment />\n',
  );
  await write(
    'content/fragment.mdx',
    '[Connect](/history/connect#device)\n\n[Reference](/reference)\n',
  );
  await write('content/connect.md', '# Connect\n');
  const load = async () => {
    await write('snapshot.json', JSON.stringify(manifest));
    return loadScopedSnapshot(manifestFile);
  };
  return { directory, write, manifest, manifestFile, load };
}

test('mounts retained entries with explicit source ownership and applicability', async (t) => {
  const { directory, manifest, load } = await fixture(t);
  const snapshot = await load();
  assert.equal(snapshot.scope, manifest.scope);
  assert.equal(snapshot.snapshot, manifest.snapshot);
  assert.deepEqual(snapshot.appliesTo, manifest.appliesTo);
  assert.deepEqual(
    snapshot.pages.map(({ routePath }) => routePath),
    ['/history/setup', '/history/connect'],
  );
  assert.equal(snapshot.context.root, path.join(directory, 'content'));
  assert.equal(
    snapshot.context.versionFile,
    path.join(directory, 'content/bindings.json'),
  );
  assert.ok(Object.isFrozen(snapshot.pages[0]));
  assert.ok(Object.isFrozen(snapshot.context));
});

test('rejects missing historical destinations, including links in fragments', async (t) => {
  const { write, load, manifest } = await fixture(t);
  delete manifest.entries['/history/connect'];
  await assert.rejects(load(), /Undeclared navigation target.*connect/);
  await write(
    'content/fragment.mdx',
    '[Current](/current/setup)\n\n[External](https://example.com)\n',
  );
  await assert.rejects(load(), /Undeclared navigation target.*current/);
  manifest.sharedRoutes.push('/current/setup');
  await load();
  await write('content/fragment.mdx', '<a href={someRoute}>Next</a>\n');
  await assert.rejects(load(), /static href/);
  await write('content/fragment.mdx', '[Next](./connect)\n');
  await assert.rejects(load(), /absolute site route/);
});

test('rejects cross-context Markdown imports and source symlinks', async (t) => {
  const { directory, write, load } = await fixture(t);
  await write('current.mdx', '`{versionJson.LYNX_VERSION}`\n');
  await write(
    'content/fragment.mdx',
    'export { default } from "../current.mdx";\n',
  );
  await assert.rejects(load(), /leaves the retained content/);
  await write(
    'content/fragment.mdx',
    'import Current from "@shared/current.mdx";\n\n<Current />\n',
  );
  await assert.rejects(load(), /relative, explicit Markdown import/);
  await rm(path.join(directory, 'content/fragment.mdx'));
  await symlink(
    path.join(directory, 'current.mdx'),
    path.join(directory, 'content/fragment.mdx'),
  );
  await assert.rejects(load(), /leaves the retained content/);
});

test('requires retained bindings, distinct entries, and canonical public routes', async (t) => {
  const { manifest, load, write } = await fixture(t);
  manifest.entries['/history/another'] = 'setup.mdx';
  await assert.rejects(load(), /distinct source file/);
  delete manifest.entries['/history/another'];
  manifest.entries['/history/setup.html'] = 'setup.mdx';
  await assert.rejects(load(), /Invalid public route/);
  delete manifest.entries['/history/setup.html'];
  manifest.bindings = './current.json';
  await write('current.json', '{}');
  await assert.rejects(load(), /bindings must be retained/);
  manifest.bindings = './content/bindings.json';
  manifest.appliesTo = {};
  await assert.rejects(load(), /appliesTo/);
});
