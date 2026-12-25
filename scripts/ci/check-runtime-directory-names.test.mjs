import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
  new URL('./check-runtime-directory-names.mjs', import.meta.url),
);

test('checks tracked runtime directories independently of file names and extensions', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'runtime-names-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Git hooks can redirect even a temporary repository to the caller's index.
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_/i.test(key)) delete env[key];
  }
  const options = { cwd, env, encoding: 'utf8' };
  execFileSync('git', ['init', '-q'], options);
  function add(file) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, '');
    execFileSync('git', ['add', '-f', '--', file], options);
  }
  const check = () => spawnSync(process.execPath, [script], options);

  add('src/components/tabs-v2/Tab.tsx');
  add('theme/steps/Step.module.scss');
  add('docs/Example/Page.mdx');
  const valid = check();
  assert.equal(valid.status, 0, valid.stderr);

  add('src/components/PlatformBadge/SVGIcons/a.svg');
  add('src/components/PlatformBadge/b.png');
  add('theme/bad_name/a.scss');
  add('theme/double--dash/a.ts');
  add('theme/2d/a.ts');
  const invalid = check();
  assert.equal(invalid.status, 1);
  assert.equal(
    invalid.stderr.match(/PlatformBadge -> platform-badge/g)?.length,
    1,
  );
  assert.match(invalid.stderr, /PlatformBadge\/SVGIcons -> svg-icons/);
  assert.match(invalid.stderr, /theme\/bad_name/);
  assert.match(invalid.stderr, /theme\/double--dash/);
  assert.match(invalid.stderr, /theme\/2d/);
});
