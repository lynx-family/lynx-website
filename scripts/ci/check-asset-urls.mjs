import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const domainsPath = fileURLToPath(
  new URL('./blocked-domains.txt', import.meta.url),
);

export const blockedDomains = readFileSync(domainsPath, 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);

const textExts = new Set([
  '.bs',
  '.cjs',
  '.css',
  '.cts',
  '.html',
  '.js',
  '.json',
  '.jsx',
  '.less',
  '.md',
  '.mdx',
  '.mjs',
  '.mts',
  '.py',
  '.scss',
  '.sh',
  '.svg',
  '.toml',
  '.ts',
  '.tsx',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
]);
const textNames = new Set([
  '.editorconfig',
  '.npmrc',
  'LICENSE',
  'NOTICE',
  'commit-msg',
  'pre-commit',
]);

// Start scheme searches only at a token boundary, not at every character
// of an inline asset. Consume the whole URL so paths are not read as hosts.
// A comment marker immediately before an explicit URL is not an authority.
const urlPrefix =
  /(?:(?<![a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/|\/\/(?![a-z][a-z0-9+.-]*:\/\/))/;
// Consume an IPv6 literal with its closing bracket. Other closing brackets
// still delimit URLs in Markdown; URL.parse validates the actual address.
const urlBody = /(?:\[[a-f0-9.]*:[a-f0-9:.]*\]|[^\s"'<>`\\)\]{}])+/;
const bareHostname = /(?<![\w.-])\.?[\w-]+(?:\.[\w-]+)+\.?(?![\w.-])/;
const referencePattern = new RegExp(
  `${urlPrefix.source}${urlBody.source}|${bareHostname.source}`,
  'gi',
);
const urlStartPattern = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;

function* referenceHostnames(reference) {
  const candidates = [reference];
  for (const candidate of candidates) {
    const value = candidate.replace(/[.,;:!?]+$/, '');
    if (!urlStartPattern.test(value)) {
      yield value.toLowerCase().replace(/^\./, '');
      continue;
    }
    const href = value.startsWith('//') ? `https:${value}` : value;
    const url = URL.parse(href);
    let hostname = url?.hostname;
    let params = url?.searchParams;
    if (!url) {
      // Recover a static host independently of the query. Even when the
      // authority is unusable, query values can contain valid resource URLs.
      const authority = href.replace(urlStartPattern, '').split(/[/?#]/, 1)[0];
      const host = authority
        .slice(authority.lastIndexOf('@') + 1)
        .split(':', 1)[0];
      hostname = URL.parse(`https://${host}`)?.hostname;
      const beforeFragment = href.split('#', 1)[0];
      const query = beforeFragment.indexOf('?');
      params = new URLSearchParams(
        query < 0 ? '' : beforeFragment.slice(query + 1),
      );
    }
    if (hostname) yield hostname.toLowerCase().replace(/\.$/, '');
    // Launch and redirect URLs can carry another URL as a query value.
    for (const parameter of params.values()) {
      if (urlStartPattern.test(parameter)) candidates.push(parameter);
    }
  }
}

export function findBlockedAssetReferences(content) {
  const violations = [];
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    // JSON and JavaScript may escape the slashes in a URL.
    for (const match of line.replace(/\\\//g, '/').matchAll(referencePattern)) {
      for (const hostname of referenceHostnames(match[0])) {
        if (
          blockedDomains.some(
            (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
          )
        ) {
          violations.push({ line: index + 1, hostname });
        }
      }
    }
  }
  return violations;
}

function main() {
  const args = process.argv.slice(2);
  const files =
    args.length > 0
      ? args
      : execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
          .split('\0')
          .filter(Boolean);

  const violations = [];
  for (const file of files) {
    if (
      !textExts.has(path.extname(file)) &&
      !textNames.has(path.basename(file))
    ) {
      continue;
    }
    // Only the policy data needs an exemption; the checker and its tests are
    // scanned like any other source. Resolve paths for staged-file callers.
    if (path.resolve(file) === domainsPath) {
      continue;
    }

    let content;
    try {
      // Do not follow symlinks into files outside the tracked source tree.
      if (!lstatSync(file).isFile()) {
        continue;
      }
      content = readFileSync(file, 'utf8');
    } catch (error) {
      // A staged deletion can still be present in git ls-files.
      if (error.code === 'ENOENT') {
        continue;
      }
      throw new Error(`Could not read ${file}`, { cause: error });
    }
    for (const violation of findBlockedAssetReferences(content)) {
      violations.push({ file, ...violation });
    }
  }

  if (violations.length > 0) {
    console.error('Blocked asset references detected:');
    for (const { file, line, hostname } of violations.slice(0, 200)) {
      console.error(`  - ${file}:${line}: ${hostname}`);
    }
    if (violations.length > 200) {
      console.error(`... and ${violations.length - 200} more`);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  main();
}
