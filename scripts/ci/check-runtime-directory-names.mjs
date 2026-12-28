import { execFileSync } from 'node:child_process';

const directoryName = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

function suggest(name) {
  const slug = name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return directoryName.test(slug) ? slug : undefined;
}

const files = execFileSync('git', ['ls-files', '-z', '--', 'src', 'theme'], {
  encoding: 'utf8',
});
const violations = new Map();
for (const file of files.split('\0')) {
  const parts = file.split('/');
  for (let i = 1; i < parts.length - 1; i++) {
    const name = parts[i];
    if (!directoryName.test(name)) {
      violations.set(parts.slice(0, i + 1).join('/'), name);
    }
  }
}

if (violations.size) {
  console.error(
    'Use lowercase kebab-case for directories under src/ and theme/:',
  );
  for (const [path, name] of violations) {
    const replacement = suggest(name);
    console.error(`  ${path}${replacement ? ` -> ${replacement}` : ''}`);
  }
  process.exitCode = 1;
}
