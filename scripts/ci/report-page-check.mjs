import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export function report({ errors, checked, allowed = [], warnings = [] }) {
  if (checked !== undefined)
    console.log(
      `Checked HTML and Markdown headings for ${checked} document routes.`,
    );
  for (const link of allowed)
    console.log(`Allowlisted internal anchor: ${link}`);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  report(JSON.parse(await readFile(process.argv[2], 'utf8')));
}
