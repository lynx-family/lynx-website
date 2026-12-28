const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');

const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

test('the Lynxtron aggregator pins stable npm versions', () => {
  const {
    dependencies,
  } = require('../packages/lynxtron-example-packages/package.json');
  for (const [name, version] of Object.entries(dependencies)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, name);
  }
});

function writeExample(parent, name, desktopDir, sources = {}) {
  const directory = path.join(parent, name.split('/')[1]);
  const files = {
    'package.json': JSON.stringify({ name, version: '1.0.0' }),
    [`${desktopDir}/main.lynx.bundle`]: 'desktop bundle',
    'output/bundle/lynx/main.lynx.bundle': 'intermediate bundle',
    'dist/web/index.html': '<html></html>',
    ...sources,
  };
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(directory, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

test('the dedicated generator publishes desktop bundles, sources and only reviewed Web hosts', (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'lynxtron-pipeline-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const generate = (script, input, output) =>
    execFileSync(process.execPath, [path.join(__dirname, script)], {
      cwd,
      stdio: 'pipe',
      // Relative overrides and no host tools, as on deployment images.
      env: { ...process.env, EXAMPLES_DIR: input, LINK_PATH: output, PATH: '' },
    });
  const metadata = (output, example) =>
    readJSON(path.join(cwd, output, example, 'example-metadata.json'));

  const notes = 'cross-platform-notes'; // The reviewed package in the Web-host allowlist.
  const sources = {
    'native/module.cc': 'implementation',
    'native/module.h': 'header',
    'native/surface.mm': 'surface',
    'native/CMakeLists.txt': 'build configuration',
  };
  const examples = path.join(cwd, 'examples');
  writeExample(examples, `@lynxtron-examples/${notes}`, 'dist/desktop');
  writeExample(
    examples,
    '@lynxtron-examples/sample',
    'dist_precompiled/desktop',
    sources,
  );

  generate('lynxtron-examples.js', 'examples', 'output');
  for (const [example, entry] of [
    [
      notes,
      {
        file: 'dist/desktop/main.lynx.bundle',
        webHostFile: 'dist/web/index.html',
      },
    ],
    ['sample', { file: 'dist_precompiled/desktop/main.lynx.bundle' }],
  ]) {
    const result = metadata('output', example);
    assert.equal(result.nativeFramework, 'lynxtron');
    assert.match(result.exampleGitBaseUrl, /lynx-community\/lynxtron-examples/);
    assert.deepEqual(result.templateFiles, [{ name: 'main', ...entry }]);
    const published = {
      [entry.file]: 'desktop bundle',
      'output/bundle/lynx/main.lynx.bundle': 'intermediate bundle',
      ...(example === 'sample'
        ? sources
        : { [entry.webHostFile]: '<html></html>' }),
    };
    for (const [file, content] of Object.entries(published)) {
      assert.ok(result.files.includes(file), file);
      assert.equal(
        fs.readFileSync(path.join(cwd, 'output', example, file), 'utf8'),
        content,
      );
    }
  }

  // A reviewed host is opt-in through the dedicated entry and full package name.
  generate('lynx-example.js', 'examples', 'generic-output');
  assert.ok(
    metadata('generic-output', notes).templateFiles.every(
      (entry) => !entry.webHostFile,
    ),
  );
  writeExample(path.join(cwd, 'other'), `@other/${notes}`, 'dist/desktop');
  generate('lynxtron-examples.js', 'other', 'unrelated-output');
  assert.deepEqual(metadata('unrelated-output', notes).templateFiles, [
    { name: 'main', file: 'dist/desktop/main.lynx.bundle' },
  ]);

  const sentinel = path.join(cwd, 'output', 'keep.txt');
  fs.writeFileSync(sentinel, 'existing example');
  assert.throws(
    () => generate('lynxtron-examples.js', 'other', 'output'),
    /output ID collision.*@lynxtron-examples\/cross-platform-notes.*@other\/cross-platform-notes/,
  );
  assert.equal(fs.readFileSync(sentinel, 'utf8'), 'existing example');
});
