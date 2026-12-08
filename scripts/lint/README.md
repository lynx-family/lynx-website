# Website ESLint gates

`eslint.config.mjs` defines the website's source and MDX admission rules:

```sh
pnpm run lint
pnpm run lint:react
pnpm run lint:mdx
node --test scripts/lint/mdx.test.mjs
```

`lint:react` checks JavaScript and TypeScript under `src/` and `theme/` for
duplicate imports, Hooks correctness, and the documented component authoring
rules. Type correctness remains in the root `typecheck` gate.

`lint:mdx` checks tracked, site-owned MDX in `docs/` and `sharedDocs/` without
prepare or module execution. Explicit paths, including new untracked documents,
can be supplied to `node scripts/lint/docs.mjs`; lint-staged uses this mode.
Missing paths are skipped for deleted staged files. The ownership selector in
`scripts/ci/documentation-files.mjs` is shared with the unused-import checker.
Website-maintained introductions in `sharedDocs/introDocs/` are included.
Lynxtron, synchronized `sharedDocs/packageDocs/`, and sections from the Lynx Stack
manifest retain their producer-owned conventions. Plain `.md`, inline examples,
fenced code, and dynamic `import()` are outside the consolidation rule.

Both gates treat `no-duplicate-imports` violations as errors. Compare exact
source strings without resolving aliases or sorting dependencies. Namespace
and named imports may remain separate where they cannot share one declaration;
source TypeScript also permits separate type and value imports. Repeated
side-effect imports and side-effect/named pairs are reported. Consolidate them
manually while preserving comments, local aliases, and the first occurrence of
each module dependency.

## MDX parser adapter

The MDX config uses `eslint-plugin-mdx`'s flat parser configuration with only
the consolidation rule enabled. `remark.mjs` loads GFM and CJK syntax from
`@lynx-js/lynx-doc-transform/parser`'s `documentationRemarkPlugins` export.
`mdx-processor.mjs` reuses that package's `prepareDocumentation` to remove
frontmatter and escape Rspress heading IDs, then maps diagnostics through its
UTF-16 source segments. Parse and preprocessing failures fail the check.

The adapter does not offer automatic fixes or suggestions, including when
ESLint is invoked with `--fix`. Keep diagnostics in original-source coordinates.
Do not enable generic Markdown formatting, fenced-code lint, or Hooks lint in
raw MDX by default: document body expressions compile inside a component even
though the ESLint AST represents them at module level. Evaluate any additional
rules against the shared parser and real documentation corpus first.

The adapter also reports `lynx/no-legacy-version-binding` for exact
`{versionJson.UPPERCASE_KEY}` bindings inside AST-approved code regions.
Use `{{version:LYNX}}`, `{{version:LYNX_DEV}}`, or `{{version:PRIMJS}}` instead.
This authoring gate shares the MDX ownership scope above and leaves frontmatter,
JSX/ESM, and fence metadata alone. The packaged compiler retains legacy support
for downstream consumers.

Import placement, portable boundaries, unused MDX bindings, public API
admission, formatting, and asset checks remain separate contracts.
Documentation Imports CI runs the MDX gate and its regressions without prepare;
Validate runs the source gate. Both already feed the required `Done` aggregate.
Lint-staged checks changed source files and documents without fixing imports.
