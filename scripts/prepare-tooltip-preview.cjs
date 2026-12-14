// Temporary preview for the unreleased Tooltip documentation and examples.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseExampleData } = require('./lynx-example.js');

const revision = 'f1ca0606dec447992fc89b54c7e021c4e01f8817';
const repository = 'https://github.com/lynx-family/lynx-ui';
const output = path.resolve('.lynx-ui-source/packages/lynx-ui-tooltip');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'tooltip-preview-'));
const source = path.join(temporary, 'source');
const bin = path.join(temporary, 'bin');
const packages = path.join(temporary, 'packages');
const packedExample = path.join(packages, 'lynx-ui-tooltip');
const env = { ...process.env, PATH: bin + path.delimiter + process.env.PATH };

function run(command, args, cwd) {
  execFileSync(command, args, { cwd, env, stdio: 'inherit' });
}

try {
  fs.mkdirSync(source);
  fs.mkdirSync(bin);
  fs.mkdirSync(packedExample, { recursive: true });
  run('git', ['init', '--quiet'], source);
  run('git', ['fetch', '--depth=1', repository, revision], source);
  run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD'], source);

  run(
    'npx',
    ['--yes', 'corepack', 'enable', '--install-directory', bin],
    source,
  );
  run(
    'pnpm',
    [
      'install',
      '--frozen-lockfile',
      '--ignore-scripts',
      '--filter',
      '@lynx-example/lynx-ui-tooltip...',
    ],
    source,
  );
  run(
    'pnpm',
    [
      'turbo',
      'build',
      '--filter',
      '@lynx-example/lynx-ui-tooltip',
      '--output-logs=errors-only',
    ],
    source,
  );
  run(
    'pnpm',
    ['pack', '--pack-destination', temporary],
    path.join(source, 'apps/examples/Tooltip'),
  );
  const archive = fs
    .readdirSync(temporary)
    .find((file) => file.endsWith('.tgz'));
  run(
    'tar',
    [
      '-xzf',
      path.join(temporary, archive),
      '--strip-components=1',
      '-C',
      packedExample,
    ],
    source,
  );
  parseExampleData({
    examplesDir: packages,
    removeLinkPath: false,
    exampleGitBaseUrl: repository + '/tree/' + revision,
  });

  const tooltip = path.join(source, 'packages/lynx-ui-tooltip');
  fs.mkdirSync(output, { recursive: true });
  for (const entry of ['docs', 'README.md', 'README_zh.md', 'package.json']) {
    fs.cpSync(path.join(tooltip, entry), path.join(output, entry), {
      recursive: true,
    });
  }
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
