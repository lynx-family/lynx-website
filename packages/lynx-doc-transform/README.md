# @lynx-js/lynx-doc-transform

Shared documentation parsing and build transforms for Lynx sites. The package
ships ESM source and TypeScript declarations; it needs no build or prepare step.

## Consumption

The OSS site uses `"@lynx-js/lynx-doc-transform": "workspace:*"`. A downstream
site can install it from its pinned website submodule:

```json
{
  "devDependencies": {
    "@lynx-js/lynx-doc-transform": "file:./path/to/website/packages/lynx-doc-transform",
    "@rsbuild/core": "2.3.3"
  }
}
```

The parser declares its own runtime dependencies. The `/rsbuild` adapter uses
the consuming site's `@rsbuild/core` peer; parser-only consumers do not need
Rsbuild. Keep the host aligned with the audited Rspress/Rsbuild versions below.

```ts
import path from 'node:path';
import { pluginVersionBindings } from '@lynx-js/lynx-doc-transform/rsbuild';

export default {
  builderConfig: {
    plugins: [
      pluginVersionBindings({
        versionFile: path.resolve('docs/public/version.json'),
        dependencyVersionsFile: path.resolve(
          'path/to/website/dependency-versions.json',
        ),
      }),
    ],
  },
};
```

Resolve paths from the consuming site's root or configuration location.
The package never locates a website checkout or reads OSS metadata implicitly.

The `/parser` entry exports `prepareDocumentation`, `parseDocumentation`,
`parseDocumentationWithSourceMap`, `compileDocumentation`, `parseDocumentationCode`, and
`documentationRemarkPlugins`. The last export is the immutable syntax-plugin
list used by the shared parser and the website's ESLint MDX adapter; it includes
GFM and CJK support without authoring rules. For example:

```js
import { parseDocumentationCode } from '@lynx-js/lynx-doc-transform/parser';

const source = '`example`';
const { tree, ranges } = parseDocumentationCode('guide.mdx', source);
// ranges: [{ start: 1, end: 8, type: 'inlineCode' }]
```

There is no root export or public source-file subpath. The binding resolver and
source editor remain internal; site-specific CI policy stays in the website.

## Documentation version bindings

`pluginVersionBindings` is a Rsbuild `api.transform` pre-transform shared by
the HTML and Markdown-export compilers. The site supplies an absolute
`versionFile` path; downstream sites must register the plugin in their own
`builderConfig.plugins` with their own metadata path. This input is required,
but its filename is not fixed: the OSS site uses `docs/public/version.json`,
and another site can supply a JSON file with the same SDK version fields.

The OSS site also passes `dependencyVersionsFile` with the absolute path to
its repository-root `dependency-versions.json`. This optional build input
defines the `{{version:KEY}}` bindings. For SDK versions, an entry uses
`{ "from": "LYNX_VERSION" }` or `{ "from": "PRIMJS_VERSION" }`, with an
optional hyphen-prefixed `suffix`. Independent components instead use
`{ "value": "0.0.2" }`. `value` cannot be combined with `from` or `suffix`.
Sites that omit the manifest use the same three default
bindings shown below. Sites with a manifest must define every `{{version:KEY}}`
they use; missing keys do not fall back to the defaults.

Sites consuming shared examples should point `dependencyVersionsFile` at the
manifest in the **same checkout** as those examples and keep their own
`versionFile`. This inherits all independent versions without copying them.
To pin just one component locally, pass `dependencyVersionOverridesFile`
with the absolute path to a JSON object mapping keys to that site's version
strings (for example, `{ "ANDROID_SERVALSVG": "0.0.2-local.1" }`).
Omit the option when no override is needed. Unlisted keys keep their manifest
values; unknown keys and attempts to override `from` bindings fail. Update
SDK values in the consuming site's metadata instead. Keep both manifest
and override files outside the site's public directory.

The default bindings for Markdown code are:

| Binding                | Value from the consuming site's metadata |
| ---------------------- | ---------------------------------------- |
| `{{version:LYNX}}`     | `LYNX_VERSION`                           |
| `{{version:LYNX_DEV}}` | `LYNX_VERSION` followed by `-dev`        |
| `{{version:PRIMJS}}`   | `PRIMJS_VERSION`                         |

An Android PrimJS autoroll can use a Maven snapshot such as
`4.3.0-alpha.0-SNAPSHOT`. Each row below is a separate example, assuming
`PRIMJS_VERSION` is `4.3.0-alpha.0`:

| Manifest entry                                                   | Code snippet                  | Result                                                                                   |
| ---------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| `"PRIMJS": { "from": "PRIMJS_VERSION" }`                         | `{{version:PRIMJS}}-SNAPSHOT` | `4.3.0-alpha.0-SNAPSHOT`. Only this snippet adds the suffix.                             |
| `"EXAMPLE": { "from": "PRIMJS_VERSION", "suffix": "-SNAPSHOT" }` | `{{version:EXAMPLE}}`         | `4.3.0-alpha.0-SNAPSHOT`. Every use of this key adds the suffix.                         |
| `"EXAMPLE": { "value": "4.3.0-alpha.0-SNAPSHOT" }`               | `{{version:EXAMPLE}}`         | `4.3.0-alpha.0-SNAPSHOT`. The complete value is fixed independently of `PRIMJS_VERSION`. |
| `"EXAMPLE": { "value": "4.3.0-alpha.0", "suffix": "-SNAPSHOT" }` | `{{version:EXAMPLE}}`         | Invalid: only `from` accepts a separate `suffix`.                                        |

For a release guide, set `PRIMJS_VERSION` to the published PrimJS version and
use `{{version:PRIMJS}}` on its own. The transform does not strip `-SNAPSHOT`
or infer the release version from an autoroll.

Supported regions include fenced and inline code, and indented code in `.md`
files. Keys absent from the active bindings fail with the original file, line,
and column. Missing values and values containing whitespace or Markdown
delimiters also fail.

Metadata fields and their values are unchanged. The compiler also accepts
`{versionJson.LYNX_VERSION}` and `{versionJson.PRIMJS_VERSION}` for downstream
compatibility. New documentation should use `{{version:KEY}}`; the website's
MDX gate rejects legacy code bindings in maintained documents.

The transform does not evaluate JavaScript or change frontmatter, prose,
JSX/ESM, fence metadata, or imports. It processes imported Markdown modules
wherever they live, including shared and generated documentation. Each module
uses the consuming build's context; parent pages do not pass context to
fragments. `?raw` requests remain literal. To document the binding syntax
itself, callers can provide exact absolute paths in `literalDocuments`.
External snippets loaded later by Rspress's `file=` remark plugin are outside
this transform; snippet files do not inherit Markdown module context.
Rspress extracts route descriptions and search metadata before compiler
transforms. Give pages an explicit frontmatter description to keep bindings
out of automatically extracted descriptions.

Before build and development compilation, including watch rebuilds, the
plugin reads the metadata and any configured manifest into a frozen snapshot.
All environments share a replaceable reference to that snapshot. Overlapping
watch cycles are not
isolated: a later transform in an earlier cycle may read a snapshot published
by a newer refresh. Each synchronous transform uses the snapshot passed to it.
Transformed modules watch all configured inputs so changes invalidate cached
modules. Refresh reads the files synchronously. If any input fails to load, the
plugin discards the snapshot. Ordinary builds fail immediately; watch and
development compilation report the error from dependent modules after
registering the inputs, so correcting JSON or recreating a missing file
triggers recompilation without restarting the watcher. Keep the manifest
outside the site's public directory.
There is no module-global metadata or result cache.

## Parser and source maps

The `/parser` entry shares the audited Rspress syntax contract
with documentation CI. Metadata removal and heading-ID escaping retain a
piecewise map to original UTF-16 source offsets. The public mdast compiler
`beforeEnter` hook identifies code content tokens without replacing parser
handlers. Container prefixes, delimiters, metadata, and synthetic characters
are excluded from editable ranges. Tests compare the collected tree with the
ordinary parser tree; dependency upgrades must preserve this contract.

`parseDocumentationWithSourceMap(file, content)` returns the same tree alongside
`source`, prepared `value`, original-source `segments`, `containerPrefixes`, and
`jsxTags`. The last two arrays use prepared UTF-16 offsets: prefixes identify
only structural Markdown indentation and quote/list markers; JSX ranges cover
complete MDX opening, closing, or self-closing tags outside code examples.
`jsxTags` covers Markdown-level MDX tags; JSX inside expressions, attributes,
or ESM uses the embedded ESTree positions instead.
Removing prefix ranges from executable slices preserves normalized code,
including literal `>` characters and JavaScript indentation. Parse failures
carry `error.prepared` with `source`, `value`, and `segments`, so callers can map
prepared error coordinates back to the original file. Existing parser exports
keep their return shapes.

The Rspress MDX audit in `scripts/ci/check-doc-import-boundaries.test.mjs`
pins the reviewed Rspress and Rsbuild versions and checks that the project's
package MDX pipeline dependencies, including `unified`, resolve to the same
installations as Rspress. The website's MDX lint regressions also require
`eslint-mdx` to use that same `unified` installation. Its direct declaration
supports the public `PluggableList` type without importing MDX's JSX types.
Updating either audited version requires reviewing the transform and watch
contracts and running the listed parser, binding, and integration tests.

Edits validate their original substring and cannot overlap. MagicString emits
a high-resolution map from transformed Markdown to original Markdown.
**Rspress 2.1.5's MDX loader discards incoming source maps**; this plugin cannot
provide an end-to-end JavaScript-to-original-MDX map until that upstream
loader supports map composition. CI's existing source-line semantics remain
unchanged.

## Verification

```sh
pnpm --filter @lynx-js/lynx-doc-transform run test
pnpm --filter @lynx-js/lynx-doc-transform run test:integration
pnpm --filter @lynx-js/lynx-doc-transform run pack:check
pnpm run prepare
pnpm run build
```

The integration fixture builds real Rspress HTML, page Markdown, and
`llms-full.txt`, including an imported fragment outside the docs root.
The watch fixtures edit the metadata or manifest during real Rsbuild watch
builds and development compilation, checking recovery from invalid JSON and
missing files in all three compiler environments, including failures on startup.
The pack check installs a tarball into an isolated temporary consumer and
verifies public imports, TypeScript declarations, and a real Rsbuild transform.
All fixtures and command logs live in the operating system's temporary directory.
The Validate CI job runs integration and pack checks; Documentation Imports
runs the unit tests without prepare. Downstream adoption also requires a build
against the updated OSS pin using the consuming site's own configuration.
