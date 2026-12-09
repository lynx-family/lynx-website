import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

// Share ownership between the MDX lint, unused-import and component-prop gates.
// Generated API routes come from the synchronization script's manifest.
const lynxStackManifest = JSON.parse(
  readFileSync(
    require.resolve('@lynx-js/lynx-stack-docs/manifest.json'),
    'utf8',
  ),
);
export const separatelyManagedDocumentationPrefixes = [
  'docs/en/lynxtron/',
  'docs/zh/lynxtron/',
  'sharedDocs/packageDocs/',
  ...lynxStackManifest.sections.flatMap(({ route, content }) =>
    Object.keys(content).map((locale) => `docs/${locale}/${route}/`),
  ),
];

/** Whether a repository-relative path belongs to this site's MDX audit. */
export function isAuditedDocumentationFile(file) {
  return (
    (file.startsWith('docs/') || file.startsWith('sharedDocs/')) &&
    path.posix.extname(file) === '.mdx' &&
    !separatelyManagedDocumentationPrefixes.some((prefix) =>
      file.startsWith(prefix),
    )
  );
}
