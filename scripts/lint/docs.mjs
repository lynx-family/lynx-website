import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

import { isAuditedDocumentationFile } from '../ci/documentation-files.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2);
const unknownOption = args.find((argument) => argument.startsWith('-'));
if (unknownOption) {
  throw new Error(`Unknown option '${unknownOption}'.`);
}

const paths = args.length
  ? args.flatMap((file) => {
      const absolute = path.resolve(file);
      // lint-staged may pass deleted files. Normalize physical paths so host
      // aliases such as /var -> /private/var cannot bypass explicit-file lint.
      return existsSync(absolute)
        ? [
            path
              .relative(repoRoot, realpathSync(absolute))
              .split(path.sep)
              .join('/'),
          ]
        : [];
    })
  : execFileSync('git', ['ls-files', '-z', 'docs', 'sharedDocs'], {
      cwd: repoRoot,
      encoding: 'utf8',
    }).split('\0');
const files = [...new Set(paths)].filter(
  (file) =>
    isAuditedDocumentationFile(file) && existsSync(path.join(repoRoot, file)),
);
if (files.length) {
  const eslint = new ESLint({ cwd: repoRoot });
  const results = await eslint.lintFiles(files);
  const formatter = await eslint.loadFormatter('stylish');
  const output = formatter.format(results);
  if (output) console.error(output);
  if (
    results.some(({ errorCount, warningCount }) => errorCount || warningCount)
  ) {
    process.exitCode = 1;
  } else {
    console.log(`Linted ${files.length} site-owned MDX documents.`);
  }
}
