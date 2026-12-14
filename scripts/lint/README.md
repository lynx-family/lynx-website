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
`scripts/ci/documentation-files.mjs` is shared with the unused-import and
component-prop checkers.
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

The MDX config uses `eslint-plugin-mdx`'s flat parser configuration with
`no-duplicate-imports` enabled. `remark.mjs` loads GFM and CJK syntax from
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

### Leading style blocks

`lynx/no-leading-style` reports each top-level `<style>` element (including
`<style jsx>`) before the first body content. The shared parser removes
frontmatter. Whitespace, imports, exports, empty or comment-only MDX
expressions, and link and footnote definitions do not start the body.
A heading, prose, code example, nonempty expression, or other JSX element
starts the body. The check also handles single-line styles parsed as JSX
inside a leading paragraph.

The check stops at that boundary. It leaves inline and fenced code, JSX
attributes such as `style={{ ... }}`, nested elements, and later styles alone.

## MDX component prop type check

`pnpm run check:mdx-component-props` (CI: the Documentation Imports job;
lint-staged on `*.{md,mdx}`) type-checks custom component usage in site-owned
MDX against each component's **actual TypeScript prop declarations**. Plain
`tsc` does not inspect MDX prose even with `checkMdx: true`, so this gate fills
that gap without a hand-maintained prop schema or hardcoded per-property rules.

For every audited document (ownership from
`scripts/ci/documentation-files.mjs`, including `sharedDocs/introDocs/`), it
reuses the shared `parseDocumentationWithSourceMap` pipeline and its UTF-16
segments, using `scripts/documentation-source-map.mjs` for diagnostic mapping
shared with the ESLint adapter. It builds an in-memory TSX module in the
document's own directory. ESM imports/exports retain explicit statement
boundaries, and body checks run inside a function with MDX's untyped `props`
binding. Parser tokens locate complete JSX tags and structural Markdown
prefixes; copying executable slices removes those prefixes without scanning
strings or stripping literal `>` characters. Quoted MDX attributes use their
parsed string values, including decoded character references. Custom components
retain paired tags and children. Text becomes string expressions, and structured
Markdown becomes JSX fragments to preserve element-shaped children without
reproducing HTML layout. Body expressions containing custom JSX are copied
intact so callback parameters keep their scope and inferred types. Nested JSX inside
custom attributes is preserved; custom JSX inside intrinsic attributes is
checked separately. Link and footnote definitions do not count as children;
components in footnote definitions receive separate checks.
Each copied slice and synthetic wrapper has a source
mapping, so diagnostics on generated syntax also surface. The program loads
the project's real
`tsconfig.json` root files (global augmentations, shared types, component
sources) to retain ambient declarations and component types; only
syntactic and semantic diagnostics on the virtual files are collected. Each
diagnostic is mapped back to the original MDX `file:line:column` with its
TypeScript code.

Capability: catches illegal prop values (e.g. `inherited="是"` against a
`'yes' | 'no'` declaration), excess or missing required props, wrong-type
attribute expressions, spreads, alias imports (including `_Foo` and `$Foo`),
member components, and child types affecting overload selection.
Standalone lowercase HTML tags are not emitted; JSX inside copied JavaScript
expressions follows TypeScript's regular JSX rules. Parse,
preparation, and source ranges that cannot be located fail loudly rather
than silently skipping a document.

### Event callback admission

Keep interaction logic in imported TSX components, such as `CopyButton`.
The gate rejects event prop bindings in executable MDX JSX: names starting
with `on` followed by an uppercase letter, including `onClick` and `onCopy`.
This applies to intrinsic and custom tags, nested JSX in expressions and
attributes, and components exported from the MDX module. Passing an imported
handler is also rejected; the TSX component must own the binding.

```mdx
<!-- Rejected: a click handler bound in MDX -->

<button onClick={() => navigator.clipboard.writeText(url)}>Copy</button>

<!-- Supported: the imported TSX component owns the interaction -->

<CopyButton text={url} />

<!-- Supported: a render expression that generates content -->

{items.map(item => <Card title={item.title} />)}
```

Named event props are rejected through the shared parser's AST before
projection. Spread props are checked against their resolved TypeScript keys,
including imported objects and unions, so `{...handlers}` cannot bypass the
rule. Spreads with `any`, `unknown`, or string-indexed keys are rejected because
the gate cannot exclude event bindings; use explicit props or move that spread
into a TSX component. Documents with event bindings fail admission before
ordinary prop checks, so no event-context projection is needed.
Inline and fenced code examples are outside this rule.
Event handlers inside imported TSX sources remain supported.

Limits:

- Dynamically typed (`any`) values are unchecked by design — TypeScript assigns
  `any` to any prop type, so `prop={someUntypedExpression}` cannot be verified.
- Imported `.mdx`/`.md` default components are opaque. For example, when A
  imports B, A's props passed to B are not checked; B's own uses of TypeScript
  components are checked when B is an audited MDX file.
- Markdown element shapes are represented by fragments; exact rendered HTML
  types and Markdown whitespace layout are outside this projection. Standalone
  body expressions without custom JSX or JSX spreads are not type-checked,
  but the event admission rule still applies to their JSX. It is not a complete
  MDX→TSX compiler.
- Diagnostics in imported TypeScript sources belong to the root `typecheck`
  gate, which runs after `prepare`. This gate checks only virtual MDX files.
- The full React ESLint rule set is intentionally not applied to raw MDX body
  expressions (they compile inside a component although represented at module
  level). This gate checks component types and event admission, not React Hooks.

Import placement, portable boundaries, unused MDX bindings, component prop
types, public API admission, formatting, and asset checks remain separate
contracts.
Documentation Imports CI runs the MDX gate and its regressions without prepare;
Validate runs the source gate. Both already feed the required `Done` aggregate.
Lint-staged checks changed source files and documents without fixing imports.
