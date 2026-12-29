# Contributing

Thanks for contributing to the Lynx website and documentation.

Use this guide for contribution workflow and shared repository contracts.
Topic-specific guidance lives with its owning code:

- [Theme and components](./src/README.md)
- [Alias contracts](./scripts/alias-contracts/README.md)
- [Compatibility data tooling](./packages/lynx-compat-data/README.md#development)
- [Media tools](./scripts/media/README.md)

## Developing

### Prerequisites

_Node_: Use Node.js 22 or newer. You can check this with:

```bash
node -v
```

_pnpm_: Make sure pnpm is available. `corepack enable` is recommended.

### Setup

```bash
pnpm install
```

Some generated data is produced during `pnpm install` through the `prepare`
script. If you change generated sources or sync tooling, run `pnpm run prepare`
before building.

### Local Development

```bash
pnpm run dev
```

Open [http://localhost:3000/](http://localhost:3000/).

### Building

```bash
pnpm run build
```

To preview the production build locally:

```bash
pnpm run preview
```

### Implementation Principles

Trace the affected behavior through its owning modules, shared contracts, and
consumers before choosing a solution. When documentation or skills disagree
with the implementation, verify claims against the relevant version's source,
types, and tests; use a focused runtime check when needed. Distinguish stale
guidance from an implementation defect before deciding what to change.

Design for the system's long-term maintenance. Put responsibilities in their
owning layers, reuse existing mechanisms, and address shared causes at their
source. Choose a coherent solution instead of accumulating local exceptions,
while keeping refactoring tied to the feature.

Keep a module's import path and exports stable for its callers so its files
can be reorganized without changing those callers.

After completing a feature, review the cumulative diff from its starting
point across all related commits. Consolidate overlapping logic and remove
superseded code, comments, documentation, and tests that only served
intermediate approaches. Keep regression tests that protect intended
behavior, and run the checks relevant to the final result.

### Writing regression tests

Name the behavior that would break for a reader, contributor, or downstream
consumer. Construct the smallest input that exercises it and assert the
observable result. For example, to test that MDX lint accepts an `@lynx` import
alongside a relative `.mdx` import, put both imports in the fixture. Linting
a guide that happens to contain both can still pass after one is removed.

Use real files when they are part of the contract: a published redirect must
still reach its destination. Release copy, example counts, and API support
data can change independently of the code that renders them; use controlled
values when testing that code.

Choose the smallest test that can distinguish correct behavior from a
plausible defect. Keep a concrete example for a known regression or boundary.
When the same rule holds across inputs, state its domain and test the rule.

| Question                                        | Approach                                              | Example                                                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Which combinations matter?                      | Enumerate a small matrix.                             | Check visible and hidden posts in each locale.                                                                                |
| What should stay true across many valid inputs? | Use property-based testing over generated inputs.     | Localizing an MDN document URL preserves its path after the locale, query and fragment.                                       |
| What should change when one input changes?      | Compare related runs (metamorphic testing).           | On the main homepage, a newer hidden post leaves the latest badge unchanged. Making it visible in the same locale updates it. |
| Which outputs must agree?                       | Compare outputs and check an independent expectation. | For an unpinned list and feed, check that both include the expected visible posts and exclude the hidden one.                 |

Derive expectations from the contract. Reusing the production filter to
select expected posts can hide the same bug in both results. Include a
case that would fail if the filter accepted everything or returned nothing.

Prefer deterministic combinations for small domains. For randomized tests,
make failures reproducible with the failing input and any seed or replay
path the runner needs. Keep broad input exploration in fast tests and use
selected integration cases to verify the behavior across components.

Run the focused test and trace its normal entry point through package
scripts and CI workflows. Call out any missing coverage or local-only
prerequisites.

## Checks

Before opening a pull request, run the relevant checks for your change:

### General

```bash
pnpm run typecheck
pnpm run lint
pnpm run format:check
pnpm run build
```

CI checks both lockfile resolution consistency and whether pnpm can consolidate
compatible dependency versions across the workspace. If `pnpm dedupe --check`
reports changes, run `pnpm dedupe` and commit the updated `pnpm-lock.yaml`.

`typecheck` checks the complete root TypeScript program with `tsconfig.json`.
It covers `src`, `theme`, `docs`, and `rspress.config.ts`, and needs the
generated compatibility data that `pnpm install` produces through `prepare`.
Plain TypeScript does not check MDX prose; the documentation checks below keep
their own contracts.

`lint` runs both ESLint gates. `lint:react` covers duplicate imports, Hooks
correctness, and the React authoring rules in the
[theme and component guide](./src/README.md) for `src` and `theme`.
`lint:mdx` checks tracked, site-owned documentation for duplicate imports,
legacy version bindings, and leading style blocks.
See the [ESLint guide](./scripts/lint/README.md) for scope and parser contracts.

### Asset References

Public content must not reference domains in
[`scripts/ci/blocked-domains.txt`](./scripts/ci/blocked-domains.txt) or their
subdomains. CI checks the supported file types across the repository;
pre-commit checks the staged files of those same types. See the
[checker guide](./scripts/ci/README.md#asset-references) for local commands
and matching rules.

### Documentation Imports

Merge static imports from the same exact module source into one declaration
whenever the syntax permits it. Multiline declarations are allowed. Preserve
bindings, aliases, comments, side effects, and the first-occurrence order of
module dependencies; alphabetical sorting is a separate concern. Namespace
and named imports may remain separate, as may TypeScript type/value imports.

Run the MDX consolidation gate for documentation import changes:

```bash
pnpm run lint:mdx
```

The gate reports original file, line, column, and source. Parse failures fail
CI. It does not lint plain `.md` examples or automatically fix imports.

For changes to imports in `docs/` or `sharedDocs/`, also run:

```bash
pnpm run check:doc-import-boundaries
```

The check parses documents without executing them, using Rspress-aligned
Markdown/MDX syntax. It reports parse errors as well as import violations.
Its boundary and parser contracts are documented in the
[alias contract guide](./scripts/alias-contracts/README.md#documentation-boundary-check).
For checker changes, also run:

```bash
node --test scripts/ci/check-doc-import-boundaries.test.mjs
```

MDX imports must be used in executable JSX, expressions, or exports. Check all
site-owned MDX with:

```bash
pnpm run check:doc-unused-imports
```

The check analyzes MDX without executing it. Both import gates include the
website-maintained introductions in `sharedDocs/introDocs/`. They exclude
Lynxtron, synchronized `sharedDocs/packageDocs/`, and API sections owned by
`@lynx-js/lynx-stack-docs`.

For changes to this checker, also run:

```bash
node --test scripts/ci/check-doc-unused-imports.test.mjs
```

### MDX Component Props

Validate component usage in site-owned MDX against the component's TypeScript
props before opening a pull request:

```bash
pnpm run check:mdx-component-props
```

This gate shares the documentation ownership selector with the MDX lint and
unused-import checks, including `sharedDocs/introDocs/`. It reports original
file, line, column, and TypeScript error code, and runs in Documentation
Imports CI without `prepare`. Lint-staged checks changed documents; CI checks
the entire maintained corpus, including after changes to component types.
See the [MDX checker guide](./scripts/lint/README.md#mdx-component-prop-type-check)
for supported expressions and limits.

Keep interaction logic in TSX components. Executable JSX in maintained MDX
must not bind event callback props (`onClick`, `onCopy`, and other `on` names
followed by an uppercase letter), including through prop spreads. Spread
props must have statically known keys so the gate can exclude event bindings.
Content-generating expressions such as `items.map(...)` remain supported.
Fenced and inline code examples may demonstrate event handlers.

For checker or diagnostic-mapping changes, also run:

```bash
node --test scripts/ci/check-mdx-component-props.test.mjs scripts/lint/mdx.test.mjs
```

### Source Boundaries

Keep runtime implementations in `src` / `theme` and documentation content and
data in `docs` / `sharedDocs`. Check source placement and runtime dependencies:

```bash
pnpm check:doc-source-placement
pnpm check:runtime-boundaries
```

See the [source boundary guide](./scripts/alias-contracts/README.md#oss-source-boundary-checks)
for supported syntax, the temporary producer-directory exception and passing
check limits.

### Writing Style

Give each Markdown/MDX page using the `doc` (default) or `doc-wide` layout
one nonempty H1 in both HTML and exported Markdown. Home and custom layouts
own their heading structure. Prefer `# Title` for a hand-written guide.
A frontmatter `title` rendered by the layout or a title supplied by imported
content works equally well. Shared fragments do not need their own H1.
**Validate** checks the [built pages and explicit exceptions](./scripts/ci/README.md#published-page-headings).

Keep English and Chinese document headings consistent in count, order, and
level. Heading text should follow the language of each page.

For heading changes, run the check enforced by **Writing Style** CI:

```bash
pnpm run check:doc-heading-parity
```

### Go Components

For changes to rendered `Go` components in `docs/` or `sharedDocs/`, run:

```bash
pnpm run check:go-components
```

When changing `defaultEntryName` selectors or generated example metadata, run
`pnpm run prepare` first, then validate selectors against that metadata:

```bash
pnpm run check:go-component-entries
```

For changes to the `Go` component checker, also run:

```bash
node --test scripts/ci/check-go-components.test.mjs
```

### Example Generators

For changes to the core Lynx example generator, run:

```bash
pnpm run test:lynx-example
```

For changes that affect the Luna or Lynxtron generators, or shared behavior
across generators, run the complete suite:

```bash
pnpm run test:example-generators
```

### Lynx Compatibility Data

Follow the [Compatibility Data](#compatibility-data) guidelines
when editing compatibility statements or reviewing their documentation links.

For changes under `packages/lynx-compat-data`, run:

```bash
pnpm --filter @lynx-js/lynx-compat-data run pack:check
```

This verifies that generated CSS property compatibility data is present in the
package tarball without committing `css/properties/*.json` to git.

## Commits

- Follow [Conventional Commits](https://www.conventionalcommits.org/) for
  commit subjects.
- Optional scopes MUST use lowercase kebab-case in commit and pull request
  subjects.
- Keep the commit subject on one line; prefer no more than 72 characters.
- Write commit subjects and bodies in concise, direct English. PR lint rejects
  characters in the Unicode Han script, including the ideographs used in
  Chinese, Japanese, and Korean. Unicode punctuation, mathematical symbols,
  and accented Latin characters are allowed.
- Use the body to explain the final change and why it matters. Prefer one
  or two short paragraphs; include details only when they explain a material
  design choice, compatibility impact, or constraint.
- Summarize related changes by intent. Omit iteration history, review rounds,
  abandoned approaches, and file-by-file or fix-by-fix inventories. When
  amending, rewrite the body around the final result instead of appending
  another progress update.
- Wrap commit message body text at 72 characters where practical. PR lint
  enforces a maximum of 80 characters per body line. Lines containing an
  HTTP(S) URL and code blocks with an unindented opening fence are exempt.
- Use optional footers in the following form:

```text
issue: #12345
doc: https://example.com
TEST: Relevant test cases
```

Use exactly one `TEST` footer. It MUST concisely summarize validation rather
than enumerate individual commands. Use lowercase `issue` and `doc`.

In commit subjects, bodies, and footers, use GitHub's `owner/repo#number`
syntax for cross-repository references, for example `lynx-community/go-web#94`.
Use bare `#number` only for issues or pull requests in this repository.
A label such as `go-web #94` still links to this repository's #94.

## Pull Requests

- Base normal changes on `main`.
- Work on a topic or development branch. Never push directly to `main` or
  any `release/*` branch.
- Use only ASCII characters in your pull request's head branch name.
- Format pull request titles as Conventional Commit subjects because they
  become commit subjects when squash-merged. Release backport titles may use
  the [documented backport format](#release-cherry-picks-and-backports) instead,
  such as `[release/4.0] fix: correct a crash`, with a prefix matching the
  target release branch.
- Pull request title subjects must contain at least 3 non-whitespace
  characters and be no longer than 72 characters.
- Renovate dependency pull requests may use longer subjects when their
  generated package name and version require it.
- Keep pull requests focused on one behavior or documentation update.
- Keep descriptions structured and concise. Use sections such as
  Summary, Rationale, Verification, and Documentation when helpful.
- Include enough context for reviewers to understand the user impact,
  affected pages, and validation performed.
- The 72-character line-wrapping convention applies only to commit message
  bodies, not GitHub issue bodies or pull request descriptions. Write those
  as normal Markdown paragraphs without forced line breaks.
- Use `owner/repo#number` for cross-repository references, as in commit messages.
- Call out changes to CI, build or generation workflows, release behavior, or
  downstream interfaces explicitly in the commit message and PR description.
- Do not include internal-only content, private URLs, or downstream-only
  implementation details in this OSS repository.
- All pull requests require human review and manual merging. Automated agents
  and reviewers must follow the policy in the
  [pull request template](./.github/pull_request_template.md).

## Documentation Routes

Follow [Rspress conventional routing](https://rspress.rs/guide/basic/conventional-route).
Do not define both `foo.md` (or `foo.mdx`) and `foo/index.md` (or
`foo/index.mdx`): they create competing `/foo` and `/foo/` page entries.
Choose one landing page for each logical route.

Existing pages may have a same-named directory containing child pages or MDX
fragments, without an index page. For example, `devtool.mdx` maps to
`/guide/devtool`, while `devtool/panels.mdx` maps to `/guide/devtool/panels`.
The directory itself does not create a route. Keep fragments excluded from
routing and check for an existing sibling page before adding an index.

Preserve published URLs when reorganizing pages. A migration to a directory
index also needs coordinated navigation, redirects, locale updates, and
compatibility-data links.

### Preserving bookmarks

Client redirects require the Rspress app to load at the original bookmark URL.
This already works on both `/` and `/next/` on the OSS site. To add a client
redirect for a moved article, edit only [client-redirects.ts](./client-redirects.ts);
the [site config](./rspress.config.ts) already registers `ClientRedirect` with that list.

All current OSS client redirects use the default `router` mode and stay within the current
deployment: a bookmark opened under `/next/` stays under `/next/`.

Match the old pathname without the deployment mount, keeping any historical
`.html` suffix. Rules are tried in order; the first match wins.
`from` is a regex source string; captures such as `$1` in `to` can preserve
the language prefix or the rest of the path.

| Where should the bookmark open?       | Rule                     | Example from `/next/`                                                                         |
| ------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| In the current deployment             | `router` (default)       | `to: '/zh/learn/gallery'` opens `/next/zh/learn/gallery` without reloading.                   |
| In a specific archive or another site | `navigation: 'document'` | `to: '/4.1/zh/article.html'` loads the archive; an absolute HTTP(S) URL loads the named site. |

If a bookmark needs to open another site, the site serving the old URL
sets `navigation: 'document'` and names the destination origin in `to`.
Write the slash before a captured path literally. For example,
`from: '^/old/(.*)$'` with
`to: 'https://archive.example/$1'` sends `/old/page` to
`https://archive.example/page`. The resolver rejects
`https://archive.example$1`: without the slash, the template puts the
capture in the hostname.

Both navigation modes replace the current history entry. The destination inherits the
bookmark's query and fragment independently unless it supplies its own.
Check what query parameters a cross-site destination will receive. With
`cleanUrls` enabled, a registered router target uses its canonical path
(e.g. `/lynx-ui/index.html` opens `/ui/`). Other targets keep the mapped spelling.

If a bookmark needs a 301/302 on the first response or must work without
JavaScript (for example, a raw Markdown URL), configure a
[host redirect](./netlify/README.md#legacy-shared-pages) to its destination.
For a site consuming the shared theme, see [Shared client redirects](#shared-client-redirects).

## Compatibility Data

Use the [LCD schema](./packages/lynx-compat-data/schemas/compat-data.schema.json)
for Lynx fields and platform semantics. For display labels and API feature
descriptions, follow the principles in MDN's
[BCD schema](https://github.com/mdn/browser-compat-data/blob/main/schemas/compat-data-schema.md#compatibility-information)
and [API guidelines](https://github.com/mdn/browser-compat-data/blob/main/docs/data-guidelines/api.md#static-api-members).

- Treat `__compat.description` as a short caption or title. The compatibility
  table and generated API statistics use it in place of the identifier.
- Omit it, or leave an existing value empty, for an ordinary instance method
  whose identifier already labels the feature clearly.
- Use a short label when a distinction is needed: `abort() static method`,
  `ImageData() constructor`, `focus event`, `reason parameter`, or
  `Returns a Promise` for a separately tracked capability.
- Keep general usage summaries in the documentation body. Put platform-specific
  implementation caveats in the relevant `support.notes`.
- Verify support claims against implementations, tests, and release evidence.
  A similar browser API is not evidence of Lynx support. Follow the package's
  [Web support guidance](./packages/lynx-compat-data/README.md#update-web-support)
  and [CSS source ownership](./packages/lynx-compat-data/README.md#css);
  change authoritative inputs rather than generated data.

Review an authored `lynx_path` against the EN documentation and its exact
`api: <compat identifier>` bindings. Flag an ancestor-page destination when a
dedicated API page exists. For shared pages, section anchors, intentional guide
destinations, or multiple page bindings, explain the selected destination in
the PR. Do not infer it from identifier names or silently choose between
main-thread and background-thread pages.

Authors and reviewers must check display labels and documentation destinations
explicitly. Schema validation, route-existence filtering, and MDX
compatibility-query checks do not establish that a label or destination is
appropriate.

## Media Assets

Before adding or replacing media, identify its consuming page, example, test,
or build step. Keep authoring/source assets out of this repository; consider an
existing asset, a smaller web export, or a documentation CDN URL. Passing the
size budget alone does not justify inclusion.

Use approved immutable documentation CDN URLs for documentation media by
default. Do not add a local copy merely to make an image available to a
documentation page. Existing local assets used by site UI under `src/` or
`theme/` are outside this documentation-media policy and do not need to be
migrated.

PR and merge-queue CI runs the `media-budget` job, which checks new regular-file
blobs for common media types, including but not limited to GIF, PNG, JPEG,
WebP, WebM, MP4, SVG, PDF, and fonts, across the repository:

- Warn above 50 KiB per new blob.
- Fail above 100 KiB per new blob or 512 KiB total new media per PR.
- Count identical new blobs once, but do not give deletion credit.

If an asset cannot meet the budget, ask a maintainer to decide
whether a reviewed exception is appropriate.

Use `scripts/media/process-doc-media.sh` to list candidates or create local
GIF/WebM and image/WebP conversions for review before CDN upload. It never
uploads files or modifies documentation sources. See
[Media tools](./scripts/media/README.md) for usage and required local encoders.

## Generated Documentation

Generated or synchronized documentation committed to the repository must match
the current source revision and generation tooling. Run the relevant generator
after changing either input, and commit all resulting additions, modifications,
and deletions. CI consistency checks must cover the complete output set.

The Validate job installs dependencies, which runs `pnpm run prepare`, and then
fails on any tracked or untracked change in the working tree. Because the check
inspects the result of the actual generation lifecycle instead of a path list,
a new committed output is covered without changing the workflow.

For example, `pnpm run prepare` fetches the revision in `lynx-ui.version`,
copies its package documentation into `sharedDocs/packageDocs/`, and generates
`sharedDocs/lynx-ui-intros.ts` from package introductions. After changing that
revision or its sync and generation tooling, run `pnpm run prepare` and commit
all changes in those output paths.

For the complete lynx-ui refresh workflow, including example version checks
and `Go` highlight updates, see the
[lynx-ui update skill](./.agents/skills/lynx-ui-docs-update/SKILL.md).

The API reference for lynx-stack packages is written and generated in
[lynx-stack](https://github.com/lynx-family/lynx-stack/tree/main/docs/content)
and copied here from the `@lynx-js/lynx-stack-docs` package by
`pnpm run sync:lynx-stack-docs`, which `pnpm install` runs as part of
`prepare`. The sections the package's `manifest.json` lists (`api/config`,
`api/genui`, `api/react` and `api/packages`, in both locales) are not
committed: change those pages in lynx-stack, then update
`@lynx-js/lynx-stack-docs` here. Old `/api/rspeedy`, `/api/react`,
testing-library and GenUI URLs are redirected by
`netlify/edge-functions/lynx-stack-api-redirects/`.

The agent-lynx and Agent Skills guides, conversation components, and interactive demos are
maintained in
[skills/packages/skills-docs](https://github.com/lynx-community/skills/tree/main/packages/skills-docs).
`pnpm run sync:skills-docs` mounts `@lynx-js/skills-docs` during
`prepare`. Package-owned Skills pages under `docs/{en,zh}/ai/skills` are committed
and updated by synchronization; website-owned pages in that directory are edited
directly. The agent-lynx pages, shared modules (`docs/_ai`) and public assets
(`docs/public/ai/agent-lynx`) remain generated and ignored. Top-level AI navigation
(`docs/{en,zh}/ai/_meta.json`) is generated and committed for review. Change
other AI navigation in `docs/{en,zh}/ai/_meta.js`; its function receives the
package section navigation and returns the complete sidebar. The website owns the AI
landing page, overall section order, AGENTS.md guide, and MCP guides. Edit
packaged content in skills and update this single dependency when it is
released; commit the synchronized skills output with the dependency change.

The complete agent-lynx chapter, including nested navigation, belongs to the
package and is replaced on synchronization. The Skills section is the disjoint
union of package-owned guides and website-owned pages. A Marketplace npm
registration does not make the registered Skill's guide package-owned.

Website-owned pages stay at their normal routes. The website maintains the complete
Skills sidebar in `docs/{en,zh}/ai/skills/_meta.json`, including package and website
pages. A consumer's `skills/_meta.js` can transform that website navigation. Skills
packages need no `_meta.json`; legacy package Skills metadata is ignored. A page omitted
from navigation remains routable; navigation does not select which files are
published. API docs, UI, A2UI, OpenUI and the external trace guides are website
sources. A duplicate file or route owner fails before synchronization writes
anything. Transfer a page by removing it from the producer and setting its
website `sourceEditUrl` in the same rollout.

Both websites use this repository's `scripts/skills-docs.mjs`. The public entry
point is `scripts/sync-skills-docs.mjs`; the internal website imports
`mountSkillsDocs` from its installed OSS website after composing the internal
package with the selected public input. The shared script leaves authored source
unchanged, cleans retired package files using its generated
`docs/.skills-docs.json` inventory, and exposes package/website source URLs for
the documentation provenance adapter. That ignored inventory is generated
metadata, not an additional authoring root. Existing package-generated
`sourceEditUrl` fields also identify package output. Other files are preserved
as website sources, including pages absent from navigation and supporting
resources. CI checks committed generated output after prepare.

For joint development, run the sync watcher alongside the website dev server:

```bash
SKILLS_DOCS_SOURCE=/path/to/skills/packages/skills-docs pnpm sync:skills-docs --watch
```

The package uses full `https://lynxjs.org/...` links for other website sections.
As with lynx-stack, synchronization makes these links site-relative only when
the target page exists in this checkout. The website build checks the resulting
internal links; the package's standalone preview checks its own pages and
anchors. The generated edit links point to the original files in skills.

## Basic MDX Components

Do not put `<style>` or `<style jsx>` blocks before the document body.
(Frontmatter, imports, exports, and MDX comments do not count as body content.)
Keep custom styles in the component's stylesheet.

Prefer Markdown for simple content. When a page needs layout or media styling,
use the shared components from `@lynx` instead of repeating long HTML blocks
and inline styles:

- Use `Figure` for a screenshot with an optional caption, `Image` for a
  standalone block image, `Caption` for a media label, and `InlineIcon` for an
  icon within a sentence.
- Use `Columns` for content that should sit side by side and wrap on narrow
  screens. Use `Table` when cells need block content or span rows or columns.

See the MDX component reference in [English](./docs/en/help/components.mdx)
or [Chinese](./docs/zh/help/components.mdx) for examples.

## Theme and Component Design

For Sass styles under `src/` and `theme/`, use `.scss`. Do not add or import
files using the indented `.sass` syntax. `check:runtime-boundaries` rejects
`.sass` source files in these trees. Do not use website aliases in stylesheet
directives (`@import`, `@use`, `@forward`).

For site UI changes under `src/` and `theme/`, see the
[Theme and Component Design guide](./src/README.md). It covers visual
consistency, component ownership, style overrides, and compatibility checks.

## CSS Reference Style

- Include a non-empty frontmatter `title` in CSS property and data-type
  references. Existing explicit H1 titles remain supported; keep their text
  consistent with the frontmatter title.
- Nest H3 `Values` under H2 `Syntax`. When values have individual headings,
  use H4, preserving their anchors and matching the other locale. Do not skip
  to H5 or replace anchored headings with standalone bold paragraphs.
  Existing value lists may be retained; adopting an anchored definition-list
  format is a separate change.
- Record initial values in `Formal definition`. Additional default-value notes
  belong in the relevant value description, without a separate default-value
  heading.
- Put the property grammar in an H2 `Formal syntax` code block that tools can
  parse with css-tree: start with `<property> = ...`, follow with one
  `<type> = ...` definition per supported type, and use only value definition
  syntax, without declarations, comments, `where` clauses, or trailing
  combinators. Keep the block identical in both locales and run
  `pnpm run check:css-formal-syntax`.
- Use `Differences from the Web` only for concrete Lynx behavior differences.
  Put reference links without a difference explanation under `See also`.
- In data-type references, `Units` is an H2 peer of `Syntax`; unit groups use
  H3.
- Keep heading and formatting corrections separate from missing translations,
  examples, and behavior explanations.

## Deployment Portability

Prepare and build tooling runs across local development, GitHub Actions,
Cloudflare Pages, Netlify, and downstream consumers. Node-based generators must
not invoke undeclared host commands. In particular, do not depend on `rsync`;
it is not available in every supported Cloudflare Pages build image.

Prefer `node:*` APIs or declared package dependencies. If an operating-system
tool is unavoidable, provision it in every caller and supported build image,
document the prerequisite, and add CI coverage for its absence or availability.
A command installed on a developer machine or GitHub-hosted runner is not
automatically part of the build contract. Keep the `Generator Portability` CI
job dependency-free.

## Downstream Compatibility

This repository is consumed by the in-house Lynx documentation site through a
pinned git submodule and local `file:` dependency.

### Consumed Paths and Tools

The downstream site consumes these OSS paths during preparation and build:

- Copied or merged content: `docs/`, `i18n.json`, and `sharedDocs/`
- Symlinked runtime: `src/` and `theme/`
- Imported configuration: `tailwind.config.js`
- Package contract: `package.json`
- Shared guide build: [`packages/lynx-doc-transform/`](./packages/lynx-doc-transform/)
  and the root [`dependency-versions.json`](./dependency-versions.json) manifest
- Generated-data inputs: `packages/lynx-living-spec/`,
  `packages/lynx-compat-data/`, `packages/lynx-example-packages/`,
  `packages/lynx-ui-example-packages/`, and
  `packages/lynxtron-example-packages/`

The downstream repository replaces `docs/public/lynx-examples` and applies
internal content overlays after copying OSS content.

Treat the manifest path, entry format, and binding keys as a downstream
contract: shared guides reference the keys, and consumers can override
independent defaults by name. Load the manifest and transform package from
the same OSS revision as the guides. Each site supplies its own SDK metadata.
Coordinate key renames, removals, or changes between SDK-derived and
independent bindings with consumers. See the
[plugin configuration](./packages/lynx-doc-transform/README.md#documentation-version-bindings).

It directly executes `scripts/luna-demo.js`, `scripts/lynx-example.js`, and
`scripts/lynxtron-examples.js`. It also imports `mountSkillsDocs` from
`scripts/skills-docs.mjs` to mount its composed AI documentation. The docs
packages supply content and composition; website mounting and cleanup are
owned here.

The downstream directly executes `scripts/lynx-living-spec.js` from its
installed `lynx-doc` dependency through its own Living Spec orchestration layer.
It prepares downstream source overlays first and runs the generator with the
downstream repository root as the working directory.

Keep these script paths, caller-working-directory behavior, environment
variables, and generated output layouts compatible with downstream callers.
For compatibility statistics, follow the package's
[documentation-root contract](./packages/lynx-compat-data/README.md#site-specific-statistics).

### Mirrored Configuration

The downstream repository maintains local versions of
`shared-route-config.ts`, `shared-og-config.ts`, `rspress.config.ts`, and
`tsconfig.json`. These files are not copied from OSS, but their runtime
contracts must remain compatible.

Host route adapters can use the [shared routing defaults](./src/lib/versioning/README.md)
with their own version metadata.

Keep OSS runtime imports compatible with downstream resolver aliases.
Coordinate changes to shared configuration exports, new aliases, or alias
ordering with downstream consumers.

### Coordinating Changes

Treat consumed paths, package names, script environment variables, output
directories, and exported configuration fields as interfaces. Do not rename,
remove, or change them without a compatibility plan and coordinated downstream
update. Keep internal-only content and behavior in the in-house repository.

The in-house scheduled sync runs daily at 09:30 UTC+8. For coordinated changes,
especially those that must land internally first, plan the landing order around
this window so an OSS change is not synced before its downstream counterpart
is ready.

When a change affects the downstream contract, run:

```bash
pnpm run prepare
pnpm run build
```

Outside the interface-specific requirements below, maintainers decide whether
downstream validation is needed based on the affected contract and available
evidence. When needed, validate against the updated OSS pin in the in-house
repository, following that repository's own setup and build instructions.

Automated reviewers must identify a specific affected interface and
compatibility concern before requesting downstream validation. Missing
downstream test evidence alone is not a defect. Respect explicit maintainer
decisions about validation; revisit them only when new changes or evidence
reveal a concrete compatibility risk. Do not report validation as passed
when a maintainer decides it is unnecessary.

### Shared Theme Slots

`Layout.beforeDocContent` defaults to the exported `BeforeDocContent` aggregate.
Downstream themes should compose that export with their own UI: custom content
replaces the slot, and `null` disables it. See the
[component contract and example](./theme/BeforeDocContent.tsx).

The export and slot semantics are downstream interfaces. Coordinate pin and
composition updates in the same change, accounting for the daily sync window.
Validate that shared and consumer content render exactly once and that caller
overrides still work.

### Shared client redirects

Each host owns its bookmark rules. The [theme entry](./theme/index.tsx)
exports `ClientRedirect` and the `ClientRedirectRule` type. To use the
component as-is, default-re-export it from a local module and register that
module once in `globalUIComponents` as `[componentPath, { redirects }]`.

For a large set of exact bookmarks, a host can generate a lookup from old
paths to new addresses and load it on demand. Register one host component
in place of `ClientRedirect` and key the lookup by the router's
`location.pathname` (without the mount). This avoids writing a separate
`{ from, to }` rule for each bookmark.

On a match, pass the address directly to the resolver from the same theme
entry. Here `location` comes from `useLocation()` and `apply` is the
callback returned by `useApplyClientRedirect()`:

```ts
const target = resolveClientRedirect(location, { to: matchedPath });
apply(target);
```

Omit `navigation` for a page in the current deployment; use
`{ to: matchedPath, navigation: 'document' }` for another deployment or site.
The resolver returns a `ClientRedirectTarget` or `undefined`. If the host
also uses pattern rules, it can pass those to the same resolver. Choose
which source wins and discard stale lookups if the location changes. See
the [consumer example](./scripts/build/fixtures/client-redirect/HostRedirect.tsx)
for the complete effect and the [bookmark navigation rules](#preserving-bookmarks)
for query and fragment handling.

Run `node --test scripts/build/client-redirects.test.ts` for rule changes.
With Chrome installed, `node --test scripts/build/client-redirects.browser.test.mjs`
also checks OSS registration and navigation through the downstream entry.

### Alias Contracts

Portable resolver aliases are downstream interfaces. Follow the
[alias contract guide](./scripts/alias-contracts/README.md) when changing alias
policy, source ownership, resolver overrides, or checker behavior.

- Keep shared policy in `registry.ts` and physical roots in source maps; do not
  maintain file inventories for alias subpaths.
- Keep consumer-private aliases in consumer modules, never in the shared
  registry.
- Declare exact local exceptions with their lifecycle and removal condition.

Shared runtime hooks belong in `src/hooks`; theme-specific hooks belong in
`theme/hooks`. Within `src`, prefer relative imports such as `../../hooks`.
OSS theme code imports shared hooks through concrete `@/hooks/use-*` entries.
See [Shared Hooks Across Runtime Mounts](./scripts/alias-contracts/UNDERSTANDING.md#shared-hooks-across-runtime-mounts)
for ownership and downstream layout details.

For registry or checker changes, run:

```bash
pnpm check:aliases
pnpm run prepare
pnpm check:alias-resolution
pnpm check:import-policy
pnpm run build
```

`check:aliases` runs the complete gate fixture suite without prepare. The
resolver and import-policy commands check the prepared repository. Migration
baselines record exact occurrences: remove or reduce entries alongside source
migrations; never add allowances for new, moved, or changed imports. Update
authoritative generator settings before regenerating their output. See the
[baseline workflow](./scripts/alias-contracts/README.md#import-policy-and-baseline-shrinking).

Changes to packaged
checker interfaces also require downstream validation against the exact
candidate revision. See the
[understanding guide](./scripts/alias-contracts/UNDERSTANDING.md) for gate
architecture and scope.

### Version References in Documentation

Use `{{version:KEY}}` for managed dependency versions in code snippets and
version-aware components for release links or QR codes in MDX. Use the same
reference in both languages. See the [version reference guide](./packages/lynx-doc-transform/VERSION_REFERENCES.md)
for supported uses and where to update the underlying versions.

### Portable Documentation Imports

Documentation runtime modules and public assets have different portability
contracts. Public files are URL-addressed resources rather than code modules.

#### Public Asset References

Rspress copies every file under `docs/public` into the build output while
preserving its path relative to that directory. These public files are
URL-addressed resources, not code modules.

Do not import from the retired `@assets` namespace in `docs/` or `sharedDocs/`.
Files under `docs/public/assets` are public URLs rather than modules, and
importing one would emit a bundled copy in addition to the public copy. There
is no replacement asset alias: use an approved immutable documentation CDN URL
by default.

When a document intentionally uses an existing public file, standard Markdown
origin-root URLs are version-aware because Rspress resolves them under the
configured documentation base:

```mdx
![Diagram](/assets/diagram.png)
```

Raw HTML and explicit MDX JSX props do not receive that standard Markdown image
handling. An unnormalized origin-root public URL such as `/assets/...` on a page
under `/4.0/` requests the current root deployment instead of
`/4.0/assets/...`. Prefer the CDN URL, or normalize an existing public URL
explicitly:

```mdx
import { normalizeImagePath } from '@rspress/core/runtime';

<img src={normalizeImagePath('/assets/diagram.png')} />
<Go img="https://lf-lynx.tiktok-cdns.com/obj/example.gif" />
```

See the
[Rspress static assets documentation](https://rspress.rs/guide/basic/static-assets)
for the `normalizeImagePath` contract. The `Go` component is stricter: its
`img` prop must be a string literal whose origin is in the approved HTTPS CDN
allowlist in `scripts/ci/check-go-components.mjs`; it cannot reference a public
file. Do not couple a document to the physical layout of `docs/public`:

```mdx
![Diagram](../../public/assets/diagram.png)
```

#### Runtime Source Imports

In this repository, `docs/` and `sharedDocs/` happen to have fixed relative
positions next to `src/` and `theme/`, so imports such as
`../../src/components/...` can appear to work. Downstream sites copy the
documentation into their own trees but mount OSS runtime source and theme
files at consumer-specific paths. The same relative import can therefore
resolve to consumer code, or to no module at all, instead of the OSS module.

The boundary check enforces only this layout rule: executable imports in
`docs/` and `sharedDocs/` must not reach `src/` or `theme/` through relative
paths. It does not validate the ownership of existing alias imports or reject
historical forms such as `@lynx/index` and `@lynx-ui/index`.

Do not rely on the relative position of a documentation file and runtime
source. Use a shared resolver alias whenever a file under `docs/` or
`sharedDocs/` imports runtime source:

```ts
// Incorrect: depends on the OSS checkout layout.
import { Example } from '../../../../src/components/example';

// Correct: resolves through the shared OSS/downstream entry.
import { Example } from '@lynx';
```

For new imports of runtime components or shared content modules, choose the
narrowest shared entry points:

| Dependencies used by documentation pages           | Import form      |
| -------------------------------------------------- | ---------------- |
| Components exported by the OSS shared entry point  | `@lynx`          |
| Components exported by the `lynx-ui` shared entry  | `@lynx-ui`       |
| Luna components exported by its exact entry point  | `@luna`          |
| AI documentation components exported by its entry  | `@ai`            |
| API Status components exported by the OSS barrel   | `@api-status`    |
| Shared package-document modules                    | `@docs/<path>`   |
| Host route metadata and helpers                    | `@route-config`  |
| Published host version metadata                    | `@version-data`  |
| Public exports of the active Rspress theme         | `@theme`         |
| MDX fragments kept within `docs/` or `sharedDocs/` | Relative imports |

Prefer the public exports of bare `@theme`, the Rspress-governed theme entry.
Direct source imports through `@theme/*` should be rare and used only when
selecting the active site's theme implementation is intentional.

`@luna` is an exact-match barrel for `src/luna/index.ts`. Use only the bare
alias; `@luna/*` subpaths are not part of the shared resolver contract.

`@ai` is an exact-match barrel for shared AI documentation components in
`src/ai/index.ts`. Use only the bare alias; `@ai/*` subpaths are not part of
the shared resolver contract.

Both entries remain required, including an empty `@ai` barrel. Consumers may
bind a local wrapper that preserves all OSS exports and adds unique names.
Mounted OSS source keeps its owner; declare wrappers in separate consumer-owned
source areas. Neither entry permits fallback roots. Gate 2 still rejects
same-name implementation replacements, even when their types are compatible.

`@route-config` and `@version-data` are exact host-provided entries. Bind them
in both runtime and TypeScript configuration before consuming updated OSS
source. They expose the existing route configuration exports and the default
version metadata object; their physical paths belong to the active host.

`@api-status` is the exact-match OSS barrel for API Status components,
separate from the extensible `@lynx` document-component barrel. It currently
exports `APIStatusLayout`. Consumers bind it directly to the mounted OSS
`src/components/api-status/index.ts` in both runtime and TypeScript
resolution; no subpaths, fallback roots, or consumer wrapper are supported.
Coordinate that binding before pinning a revision whose documentation uses
the entry.

For new imports, omit JS/TS file extensions and a trailing `/index`. Existing
imports that include `/index` remain supported and can be migrated separately.
Existing `@lynx/*` and `@lynx-ui/*` direct imports are migration debt, not
stable file-level Component APIs. Before replacing a relative or private
component import, export the symbol from the owning bare entry in every
consumer, then import it from that entry.

Treat each alias as an ownership boundary. Import a symbol from the entry point
that owns it, even if another site currently re-exports that symbol from an
aggregate barrel:

```ts
// Incorrect: relies on a downstream @lynx barrel re-exporting lynx-ui.
import { UIApiTable } from '@lynx';

// Correct: owned by the lynx-ui documentation components.
import { UIApiTable } from '@lynx-ui';
```

Some downstream resolvers map one alias to an ordered list of source roots.
Those roots are fallbacks, not a merged namespace: resolution stops at the
first matching module. A downstream bare `@lynx` or `@lynx-ui` wrapper must
re-export the complete OSS barrel and may add uniquely named exports.
Existing direct component subpaths must resolve to OSS-owned source; a
consumer-owned replacement is a migration violation even if its exports
look compatible. Coordinate bare exports before shared documents use them.

Existing `@/*` imports remain **temporarily** supported for compatibility, but do
not add one for a new OSS documentation component. Promote the component
through the owning bare barrel. Downstream consumers may resolve `@` through
multiple source roots, where an earlier match shadows later roots.

### Host-Root Imports

`@site` resolves to the consuming site's repository root. Existing `@site/*`
imports remain **temporarily** supported for OSS/downstream compatibility.
Do not add new `@site/*` dependencies. For new code:

- Use a relative import when the target remains inside the owning OSS module.
- Use an OSS-owned package export for reusable shared code.
- Use a documented exact-match resolver alias when a downstream site must
  intentionally inject configuration. For example, `@og-config` is configured
  as the exact-match `@og-config$` alias in Rspress.

## Release Cherry-picks and Backports

This section is the source of truth for choosing source and target branches for
release backports.

### Branch Direction

Open a pull request from a topic or development branch into the newest branch
to which the change applies. The pull request base is normally `main`. Use a
release branch as the base only in the rare case that the change is
intentionally specific to that release and does not apply to `main`.

Keep SDK availability notices enabled while a release serves the site root.
Disable them only when the site becomes a frozen archive. The site config
uses the declared documentation home, so cutting a branch requires no
manual toggle. See
[SDK release status by publication target](./src/components/version-info/README.md#release-status-by-publication-target).

When the same change is needed on older releases, cherry-pick it from the
newest applicable branch toward older release branches. Never cherry-pick from
an older release branch into a newer release branch or into `main`. If a fix
applies to `main`, land it there before backporting it.

The automated Cherry-pick request workflow accepts only a source pull request
merged into the repository's default branch, currently `main`, that does not
change files under `.github/workflows/`. A pull request with a release branch
as its base cannot be used as the automated source.

Backport a release-specific source pull request manually. For each target,
create a topic or development branch and open a separate pull request for
normal review and approval. Use
`[release/x.y] <original-commit-subject>` for a literal cherry-pick or
`[release/x.y] <concise-subject>` for an adapted backport. Do not land an
equivalent change on `main` solely to make it eligible for the automated
workflow. Handle workflow-changing sources manually or with an explicitly
permitted token as described in [Configuration](#configuration).

### Requesting a Release Cherry-pick

Release cherry-picks are requested through the **Cherry-pick request** issue
form. Comment commands such as `/cherry-pick release/4.0` are no longer a
supported entry point.

This keeps write-capable automation behind an explicit repository-permission
approval step and gives each request a durable audit trail.

To request a release cherry-pick:

1. Open a new issue with the **Cherry-pick request** issue form.
2. Enter the merged source pull request.
3. Select one or more target release branches.
4. Explain why the change is needed and choose a risk level.
5. Wait for a user with repository triage access or greater to add
   `cherry-pick:request`. Automation does not run before this label is added.
6. Wait for validation to mark the request as pending approval.
7. A user with write, maintain, or admin permission must add the
   `cherry-pick:approved` label to start execution.

The workflow creates pull requests only. Generated cherry-pick pull requests
still require the normal review, required checks, CODEOWNERS, and branch
protection process.

#### Maintainer approval and retries

Before adding `cherry-pick:approved`, verify the request details shown in the
Issue. The workflow records those details and the approver, then starts that
version of the request. Editing or closing the Issue afterward does not change
or cancel work that has already started.

The workflow automatically removes `cherry-pick:approved` after recording the
approval. This does not cancel the execution. Adding the label while another
execution is running is ignored; wait for the active run to finish before
approving another attempt.

If a target conflicts or fails, fix the issue manually or update the request,
ensure `cherry-pick:approved` is absent, then add it to retry. Targets that
already produced a valid generated pull request are skipped on retry.

If validation or execution is interrupted after approval, the recovery job
removes the approval label and moves the request to `cherry-pick:failed`. Inspect
the failed workflow run before approving the request again.

#### Adding newly enabled targets

An existing request can be reused after another release branch is explicitly
enabled in the workflow configuration. Edit **Target release branches** in the
Issue body and add a checked item such as `- [x] release/4.1`, then reopen the
Issue if it is closed.

Editing or reopening the request revalidates it and returns a valid request to
`cherry-pick:pending-approval`. Changing the source PR (which is prohibited and
makes the request invalid), target branches, or risk level, and every reopen,
clears the previous approval metadata. A reason-only edit does not change the
approval fingerprint, but execution still requires a new approval label event
after revalidation. A user with write, maintain, or admin permission must add
`cherry-pick:approved` again. Existing generated pull requests are reused or
skipped, so execution creates pull requests only for targets that are still
missing.

The source PR is fixed when the request is first initialized and cannot be
changed. Editing the **Source PR** field makes the request invalid without
changing its recorded source. Restore the original value to continue using the
request, or open a new Cherry-pick request for a different source PR.

### Configuration

The allowed target branches are defined in
[`.github/cherry-pick-config.json`](./.github/cherry-pick-config.json) and must
match the options in
[`.github/ISSUE_TEMPLATE/cherry_pick_request.yml`](./.github/ISSUE_TEMPLATE/cherry_pick_request.yml).
After changing either file, run:

```bash
node .github/scripts/cherry-pick-request.mjs check-config
```

Pull requests that change GitHub Actions workflow files cannot be
automatically cherry-picked with the default `GITHUB_TOKEN`; handle those
backports manually or with a token that explicitly has workflow permission.

## Agent Skills

Use these local references as needed for Rspress configuration and theme work:

- [rspress-best-practices](./.agents/skills/rspress-best-practices/SKILL.md)
  for Rspress configuration, content, navigation, MDX, assets, and deployment.
- [rspress-custom-theme](./.agents/skills/rspress-custom-theme/SKILL.md)
  for theme variables, style overrides, Layout slots, and component ejection.

The copies are based on
[Rstack skills revision c22a21b](https://github.com/rstackjs/agent-skills/tree/c22a21bbdbc639d1b0f3ddc7aea0bc720f19dbb0/skills),
with local corrections. Each includes the upstream repository's MIT license:
[best practices](./.agents/skills/rspress-best-practices/LICENSE) and
[custom theme](./.agents/skills/rspress-custom-theme/LICENSE).
Preserve the licenses and update the source revision above when refreshing
from upstream.

Put project-specific rules in this guide or the owning README.
This repository's media, alias, generated-content,
and downstream contracts take precedence over generic skill examples.
Use the existing
[description governance skill](./.agents/skills/doc-description-governance/SKILL.md)
for page descriptions.
