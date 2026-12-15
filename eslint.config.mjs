import { fileURLToPath } from 'node:url';

import { defineConfig } from 'eslint/config';
import * as mdx from 'eslint-plugin-mdx';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

import { separatelyManagedDocumentationPrefixes } from './scripts/ci/documentation-files.mjs';
import { createMdxProcessor } from './scripts/lint/mdx-processor.mjs';

const COMPONENT_TYPE_MESSAGE =
  'Define props with an explicit type or interface and annotate the function parameters directly.';

// Type correctness belongs to `typecheck`; keep documentation-specific import
// placement, boundary and unused-binding contracts in their existing gates.
export default defineConfig(
  {
    files: ['src/**/*.{js,jsx,ts,tsx}', 'theme/**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'react-hooks': reactHooks,
    },
    rules: {
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // `no-restricted-types` matches the written type name, so the unqualified
      // names cover direct imports such as `import type { FC } from 'react'`.
      // A renamed import, e.g. `FC as C`, stays undetected; banning the import
      // itself would also reject the legitimate `import * as React` namespace
      // form used by the vendored `src/components/ui` primitives.
      '@typescript-eslint/no-restricted-types': [
        'error',
        {
          types: {
            'React.FC': { message: COMPONENT_TYPE_MESSAGE },
            'React.FunctionComponent': { message: COMPONENT_TYPE_MESSAGE },
            FC: { message: COMPONENT_TYPE_MESSAGE },
            FunctionComponent: { message: COMPONENT_TYPE_MESSAGE },
          },
        },
      ],
    },
  },
  {
    ...mdx.flat,
    name: 'lynx/mdx',
    files: ['docs/**/*.mdx', 'sharedDocs/**/*.mdx'],
    ignores: separatelyManagedDocumentationPrefixes.map(
      (prefix) => `${prefix}**`,
    ),
    languageOptions: {
      ...mdx.flat.languageOptions,
      parserOptions: {
        ...mdx.flat.languageOptions.parserOptions,
        remarkConfigPath: fileURLToPath(
          new URL('./scripts/lint/remark.mjs', import.meta.url),
        ),
      },
    },
    processor: createMdxProcessor(),
    // Only the consolidation gate is enabled in MDX. In particular, raw MDX
    // expressions are not component functions for React's Hooks lint rules.
    rules: { 'no-duplicate-imports': 'error' },
  },
);
