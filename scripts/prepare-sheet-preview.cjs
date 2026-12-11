// Temporary for the Sheet docs preview while its examples are awaiting release.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseExampleData } = require('./lynx-example.js');

const source = path.resolve('.lynx-ui-source');
const example = path.join(source, 'apps/examples/Sheet');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-preview-'));
const packedExample = path.join(temporary, 'lynx-ui-sheet');

function run(command, args, cwd) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

try {
  run(
    'npx',
    [
      '--yes',
      'corepack',
      'pnpm',
      'install',
      '--frozen-lockfile',
      '--ignore-scripts',
      '--filter',
      '@lynx-example/lynx-ui-sheet...',
    ],
    source,
  );
  run(
    'npx',
    [
      '--yes',
      'corepack',
      'pnpm',
      'turbo',
      'build',
      '--filter',
      '@lynx-example/lynx-ui-sheet',
      '--output-logs=errors-only',
    ],
    source,
  );
  run(
    'npx',
    ['--yes', 'corepack', 'pnpm', 'pack', '--pack-destination', temporary],
    example,
  );
  const archive = fs
    .readdirSync(temporary)
    .find((file) => file.endsWith('.tgz'));
  fs.mkdirSync(packedExample);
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
  const revision = fs.readFileSync('lynx-ui.version', 'utf8').trim();
  parseExampleData({
    examplesDir: temporary,
    removeLinkPath: false,
    exampleGitBaseUrl:
      'https://github.com/lynx-family/lynx-ui/tree/' + revision,
  });
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
