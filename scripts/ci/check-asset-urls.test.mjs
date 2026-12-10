import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  blockedDomains,
  findBlockedAssetReferences,
} from './check-asset-urls.mjs';

const scriptPath = fileURLToPath(
  new URL('./check-asset-urls.mjs', import.meta.url),
);
const domainsPath = fileURLToPath(
  new URL('./blocked-domains.txt', import.meta.url),
);
const domain = blockedDomains[0];

function fixture(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'asset-urls-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function run(directory, files = []) {
  return spawnSync(process.execPath, [scriptPath, ...files], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 30_000,
  });
}

test('policy contains unique, lowercase domain suffixes', () => {
  assert.ok(blockedDomains.length > 0);
  assert.equal(new Set(blockedDomains).size, blockedDomains.length);
  for (const suffix of blockedDomains) {
    assert.match(suffix, /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/);
  }
});

test('rejects every configured domain and its subdomains', () => {
  for (const suffix of blockedDomains) {
    for (const hostname of [suffix, `one.two.${suffix}`]) {
      assert.deepEqual(
        findBlockedAssetReferences(`https://${hostname}/asset.png`),
        [{ line: 1, hostname }],
      );
    }
  }
});

test('rejects case variants, ports, userinfo, and trailing DNS dots', () => {
  for (const reference of [
    `HTTPS://${domain.toUpperCase()}:443/asset`,
    `http://user:password@${domain}:8080/asset`,
    `https://${domain}./asset`,
    `https://one.${domain}.:443/asset`,
  ]) {
    const result = findBlockedAssetReferences(reference);
    assert.equal(result.length, 1, reference);
    assert.ok(result[0].hostname.endsWith(domain), reference);
  }
});

test('rejects protocol-relative, escaped, and non-HTTP URL references', () => {
  for (const reference of [
    `//${domain}/asset`,
    `https:\\/\\/${domain}\\/asset`,
    `wss://${domain}/socket`,
    `ftp://${domain}/asset`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [
      { line: 1, hostname: domain },
    ]);
  }
});

test('checks URLs next to line-comment markers without treating paths as hosts', () => {
  for (const prefix of ['//', '// ', '']) {
    assert.deepEqual(
      findBlockedAssetReferences(`${prefix}https://${domain}/asset`),
      [{ line: 1, hostname: domain }],
    );
    assert.deepEqual(
      findBlockedAssetReferences(`${prefix}https://example.com/${domain}`),
      [],
    );
  }
});

test('continues scanning after a long inline asset on the same line', () => {
  const image = Buffer.from(
    `<svg><!--${'inline artwork '.repeat(4000)}--></svg>`,
  ).toString('base64');
  const line = `<img src="data:image/svg+xml;base64,${image}"/><img src="//${domain}/asset"/>`;
  assert.deepEqual(findBlockedAssetReferences(line), [
    { line: 1, hostname: domain },
  ]);
});

test('rejects bare hostnames in prose and configuration', () => {
  for (const reference of [
    domain,
    `${domain.toUpperCase()}.`,
    `HOST=one.${domain}:443`,
    `Contact user@${domain}`,
    `https:&#47;&#47;${domain}/asset`,
  ]) {
    assert.equal(findBlockedAssetReferences(reference).length, 1, reference);
  }
});

test('normalizes percent-encoded URL hostnames', () => {
  const encoded = `%${domain.charCodeAt(0).toString(16)}${domain.slice(1)}`;
  assert.deepEqual(findBlockedAssetReferences(`https://${encoded}/asset`), [
    { line: 1, hostname: domain },
  ]);
});

test('keeps bracketed IPv6 hosts intact without consuming Markdown delimiters', () => {
  for (const origin of [
    'https://[::1]',
    'https://reader@[2001:db8::1]:8443',
    '//[::ffff:192.0.2.1]:8080',
  ]) {
    const resource = `https://${domain}/asset`;
    const hit = [{ line: 1, hostname: domain }];
    assert.deepEqual(
      findBlockedAssetReferences(`${origin}/${domain}?filename=${domain}`),
      [],
    );
    assert.deepEqual(
      findBlockedAssetReferences(
        `${origin}/?url=${encodeURIComponent(resource)}`,
      ),
      hit,
    );
    assert.deepEqual(
      findBlockedAssetReferences(`[${origin}](${resource})`),
      hit,
    );
  }
});

test('rejects resource URLs nested in launch and redirect query values', () => {
  const resource = `https://${domain}/asset?key=value`;
  for (const reference of [
    `file://example?url=${resource}`,
    `lynx://example?url=${encodeURIComponent(resource)}`,
    `https://example.com:invalid/?url=${resource}`,
    `https://example.com:invalid/?url=${encodeURIComponent(resource)}`,
    `https://[::1]:invalid/?url=${resource}`,
    `https://example.com/?redirect=${encodeURIComponent(`https://example.org/?url=${encodeURIComponent(resource)}`)}`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [
      { line: 1, hostname: domain },
    ]);
  }
});

test('rejects hostname suffix fragments and URLs with templated or invalid ports', () => {
  for (const reference of [
    `https://${domain}:invalid/asset`,
    `https://${domain}:\${port}/asset`,
    `https://\${subdomain}.${domain}/asset`,
    `const suffix = '.${domain}';`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [
      { line: 1, hostname: domain },
    ]);
  }
});

test('handles Markdown, HTML, CSS, and sentence punctuation', () => {
  for (const reference of [
    `[Asset](https://${domain}/asset)`,
    `<img src="https://${domain}/asset" />`,
    `background: url(https://${domain}/asset);`,
    `See https://${domain},`,
    `See https://${domain}.`,
    `See https://${domain}!`,
    `See \`https://${domain}\`.`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [
      { line: 1, hostname: domain },
    ]);
  }
});

test('requires a full hostname or a dot-delimited suffix', () => {
  for (const reference of [
    `https://not${domain}/asset`,
    `https://${domain}.example.com/asset`,
    `https://one.${domain}.example.com/asset`,
    `https://${domain}evil/asset`,
    `not${domain}`,
    `${domain}.example.com`,
    `one.${domain}.example.com`,
    `${domain}evil`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [], reference);
  }
});

test('allows public links and domain-like URL paths on allowed hosts', () => {
  for (const reference of [
    'https://github.com/bytedance',
    'https://www.bytedance.com',
    'https://lf-lynx.tiktok-cdns.com/obj/asset.png',
    'const tos = 1; const tosv = 2;',
    `https://example.com/${domain}`,
    `https://example.com?filename=${domain}`,
    `https://example.com:invalid/${domain}?filename=${domain}`,
    `https://example.com:invalid/#fragment?url=https://${domain}`,
    `https://${domain}@example.com/asset`,
  ]) {
    assert.deepEqual(findBlockedAssetReferences(reference), [], reference);
  }
});

test('reports multiple references with LF and CRLF line numbers', () => {
  for (const newline of ['\n', '\r\n']) {
    assert.deepEqual(
      findBlockedAssetReferences(
        [
          '# Assets',
          `https://${domain}/one //one.${domain}/two`,
          '',
          `HOST=${domain}`,
        ].join(newline),
      ),
      [
        { line: 2, hostname: domain },
        { line: 2, hostname: `one.${domain}` },
        { line: 4, hostname: domain },
      ],
    );
  }
});

test('CI and staged paths select the same source extensions and filenames', (t) => {
  const directory = fixture(t);
  execFileSync('git', ['init', '-q'], { cwd: directory });
  const checked = [
    'example.md',
    'config with spaces.json',
    'index.bs',
    'netlify.toml',
    'script.py',
    'install.sh',
    '.npmrc',
    '.editorconfig',
    'LICENSE',
    'NOTICE',
    'commit-msg',
    'pre-commit',
    'pnpm-lock.yaml',
    'line\nbreak.txt',
  ];
  // Identical contents distinguish name-based selection from a binary sniff.
  const skipped = ['photo.png', 'font.woff2', 'unknown', 'example.custom'];
  for (const file of [...checked, ...skipped]) {
    writeFileSync(path.join(directory, file), `https://${domain}/asset\n`);
  }
  execFileSync('git', ['add', '--', ...checked, ...skipped], {
    cwd: directory,
  });
  writeFileSync(
    path.join(directory, 'untracked.txt'),
    `https://${domain}/asset`,
  );
  for (const files of [[], [...checked, ...skipped]]) {
    const result = run(directory, files);
    assert.equal(result.status, 1, result.stderr);
    for (const file of checked) {
      assert.ok(result.stderr.includes(`${file}:1: ${domain}`), result.stderr);
    }
    for (const file of [...skipped, 'untracked.txt']) {
      assert.ok(!result.stderr.includes(file), result.stderr);
    }
  }
});

test('explicit CLI paths use the same rules and print only hostnames', (t) => {
  const directory = fixture(t);
  const file = path.join(directory, 'staged.mdx');
  writeFileSync(
    file,
    `Allowed text\nhttps://${domain}/private-path?token=value\n`,
  );

  const result = run(directory, [file]);
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stderr.includes(`${file}:2: ${domain}`), result.stderr);
  assert.ok(!result.stderr.includes('private-path'));
  assert.ok(!result.stderr.includes('token=value'));

  writeFileSync(file, 'https://example.com/asset');
  const allowed = run(directory, ['staged.mdx']);
  assert.equal(allowed.status, 0, allowed.stderr);
});

test('exempts the domain list and skips deleted files and symlinks of supported types', (t) => {
  const directory = fixture(t);
  const target = path.join(directory, 'target.txt');
  writeFileSync(target, `https://${domain}/asset`);
  symlinkSync(target, path.join(directory, 'link.txt'));

  const result = run(directory, [
    domainsPath,
    path.relative(directory, domainsPath),
    'deleted.txt',
    'link.txt',
    scriptPath,
    fileURLToPath(import.meta.url),
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(run(directory, [target]).status, 1);
});
