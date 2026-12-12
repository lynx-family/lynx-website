# SDK Version Information

Internal guidance for the section-level [Since component](./Since.tsx),
[page component](../../../theme/versioning/PageSdkSince.tsx), and
[build plugin](../../../scripts/build/plugin-sdk-since.ts).

[Shared SDK rules](../../lib/versioning/) own version parsing,
comparison, release-state resolution, baseline visibility, and page eligibility.
The build plugin, `useSdkSince`, and page component import these pure functions.
This module has no React, Rspress, or filesystem dependencies. The build plugin
reads the host's stable series, validates routes, and supplies site settings
through `themeConfig.sdkVersioning`. The hook uses those settings and localized
copy; the components own rendering and interaction.

## Rendering Ownership

Page and section requirements have separate HTML and SSG Markdown entry
points. `Since.tsx` owns local grouping and authored children.
`theme/versioning/PageSdkSince.tsx` owns page eligibility and
page-level Markdown. Neither renderer delegates to the other, so their presentation and Markdown can evolve
independently.

Both use the private `useSdkSince` hook for the label, baseline visibility,
and optional localized release text. `UnreleasedSdkDetails` renders the
unreleased explanation and release link in both outputs. `SinceIndicator` owns the HTML
capsule and its accessible release-details interaction.
The renderers select an internal `page`, `compact`, or `note` variant.
Heading spacing for compact labels and collapsible animations live in
`SinceIndicator.module.css`. Authors do not select a visual variant.

The theme imports the shared renderers and hook from `@/components/version-info`.
Of this module's exports, only `Since` and `SinceProps` are public through `@lynx`. Page rendering
belongs to the theme; authors declare frontmatter rather than selecting a
page variant of the local component.

## Page-level SDK Versions

New handwritten guide pages with one SDK version requirement can declare it
in frontmatter:

```yaml
---
since: '4.3'
---
```

`since` is the minimum Lynx SDK version for the capability or usage described
by the whole page, not its creation or last-updated version. Use a quoted
`x.y` string; numeric values, patch versions, and `next` are not accepted.
Keep existing English/Chinese counterparts consistent. No declaration means
no support assertion.

The theme displays a small capsule before the document's H1 through
`Layout.beforeDocContent`. With release status enabled, if `since` is at or
below the site's `latestStable`, it shows `Lynx x.y+` with the L icon. Unreleased versions
show the same version label with the L star icon in an expandable capsule.
Hovering or focusing it shows an `Unreleased` tooltip, which is hidden while
expanded. Expanding it shows the unreleased status, latest stable version,
and a link to
[Lynx releases](https://github.com/lynx-family/lynx/releases).
Unreleased means not yet included in a stable SDK
release; it does not promise a Nightly or beta/RC artifact or imply
Experimental API stability.

Only `docs/{en,zh}/guide` document routes participate. Imported fragments,
synced/generated references, and other product version axes are outside this
contract. Do not duplicate API compatibility data, infer platform support, or
apply one version to a page whose instructions require different versions.
Retain explicit platform and local version restrictions in the body.

## Local SDK Requirements

Import `Since` from the public `@lynx` barrel for requirements that apply to a
section, method, or individual capability:

```mdx
import { Since } from '@lynx';

<Since since="3.4" />

<Since since="4.5">

Heap snapshot collection currently supports QuickJS only.

</Since>
```

Place the compact form immediately below the affected heading. A released
requirement is a blue text label. Its background uses a lighter Info tint
in light mode and the theme's original Info tint in dark mode. An unreleased
requirement adds a sparkle and a disclosure chevron. With children, `Since`
renders a Note-style block whose title retains the brand icon. Only the
unreleased explanation collapses; the authored content stays visible.

Both forms read `latestStable` and `baseline` from `themeConfig.sdkVersioning`.
Explicit props override these two site values independently. The site-wide
`showReleaseStatus` setting cannot be overridden by component props.
For annotated content, the host must supply a stable series through the
plugin unless a local example sets `latestStable` explicitly.
The HTML baseline hides only the indicator; children retain their content
block. Markdown always preserves version facts and groups the version, release
status, and children in one blockquote. Without children it emits plain paragraphs.

Keep English and Chinese declarations and restrictions consistent. Scope
requirements to verified capabilities; an optional newer feature does not raise
the whole page's minimum. Keep engine, platform, and DevTool restrictions in the
body. Use a regular Note for usage changes across versions or for other products'
version axes, such as React or ReactLynx packages.

## Site Configuration

On `main`, both plugins read the same file for different purposes:

```ts
// Rsbuild: resolve dependency versions in code snippets before compilation.
pluginVersionBindings({ versionFile, dependencyVersionsFile });

// Rspress: validate guide frontmatter and supply availability to the theme.
pluginSdkSince(docsRoot, {
  versionFile,
  baseline: '3.2',
  showReleaseStatus: true,
});
```

The plugin shares these settings with the theme through
`themeConfig.sdkVersioning` and uses the same `latestStable` for validation.
Both versions must be quoted `x.y` strings, and `baseline` must not exceed
`latestStable`. Omitting `baseline` displays every annotated version.

In [version.json](../../../docs/public/version.json), exactly one `versions`
entry must have `type: "latest"`. Its `version_number` supplies the stable
SDK series. `current_version` selects the site entry; `LYNX_VERSION` and
`PRIMJS_VERSION` are install targets used by [code bindings](../../../packages/lynx-doc-transform/VERSION_REFERENCES.md).
Neither selects the latest stable series.

`pluginSdkSince(docsRoot)` defaults to the host's `public/version.json`
under `docsRoot`, without the OSS baseline. Hosts with a different metadata
format can pass an explicit `latestStable` instead of `versionFile`.
The OSS site sets `baseline: '3.2'` in [rspress.config.ts](../../../rspress.config.ts).

`showReleaseStatus` defaults to `true`. Setting it to `false` keeps `Lynx x.y+`
and authored content, but removes the star, Unreleased tooltip, expansion, and
release explanation from both page and local indicators. Exported Markdown
also omits release status while retaining the SDK version. Baseline hiding
and metadata validation still apply. Configure it through the plugin only;
do not duplicate these settings in `themeConfig`.

Capsules with `since <= baseline` are omitted entirely, including their
spacing. Keep the frontmatter fact: exported Markdown still includes the
version statement, and unannotated pages remain unspecified. The baseline
is a display threshold, not an assertion that older SDKs are unsupported,
and should not advance automatically with each release.

### Release status by publication target

- **`main` and PR previews targeting `main`:** Keep `showReleaseStatus: true`.
  The `latest` entry in `main`'s `docs/public/version.json` identifies the
  stable SDK series. Build from the checked-out revision so a PR that moves
  `latest` from `4.2` to `4.3` previews `since: '4.3'` as released in both
  HTML and Markdown. Neither output fetches `/next/version.json` or
  `/version.json` from the live site.
- **Independently published `release/x.y` or frozen archives:** When cutting
  a release branch that includes this plugin, set `showReleaseStatus: false`
  in the `pluginSdkSince` options in that branch's `rspress.config.ts`.
  Its version file is a snapshot: after SDK 4.3 ships, a snapshot that still
  marks 4.2 as `latest` would incorrectly call 4.3 unreleased. Keep the
  authored `since` values; only the release commentary is turned off.
  Archives that predate the plugin need no change.

Set this policy explicitly for the published site. The plugin does not
inspect the Git branch name or URL. If a downstream site needs current
release status, pass the plugin a `versionFile` from a pinned `main`
revision, or the `latestStable` derived from it, and rebuild when that input
changes. Its code snippets can still use the site's own install targets.

This feature does not change deployment or release-branch policy. Making
`main` the default documentation entry and ending routine release-site
branching first requires validated scoped snapshots for historical content,
including necessary dependency, example, and artifact bindings, and a
version-retention strategy for synced/generated documentation.

## Verification

Builds validate the metadata and locale parity using Rspress's actual routes.
For changes to rendering, the version resolver, or validation, run from the
repository root:

```bash
node --import tsx --test scripts/build/sdk-since.test.ts
node --experimental-vm-modules --test scripts/since-rendering.test.mjs scripts/theme-before-doc-content.test.mjs
```

Shared runtime and configuration changes also require `pnpm run prepare` and
`pnpm run build`, followed by downstream validation against the updated OSS pin.
