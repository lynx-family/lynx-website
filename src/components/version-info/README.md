# SDK Version Information

Internal guidance for the section-level [Since component](./Since.tsx),
[page component](../../../theme/versioning/PageSdkSince.tsx), and
[build plugin](../../../scripts/build/plugin-sdk-since.ts).

[Shared SDK rules](../../lib/versioning/) own version parsing,
comparison, release-state resolution, baseline visibility, and page eligibility.
The build plugin, `useSdkSince`, and page component import these pure functions.
The shared rules have no React, Rspress, or filesystem dependencies. The build plugin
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
availability notice and release link in both outputs. `SinceIndicator` owns the HTML
capsule and its accessible release-details interaction.
The renderers select an internal `page`, `compact`, or `note` variant.
[SinceIndicator.module.css](./SinceIndicator.module.css) owns the three
variants and their shared interaction styles. Set `--sdk-since-icon-size`
on the variant. Only the SVG maps it to `--icon-size`. Release link styles
are scoped to the disclosure, leaving authored links untouched.
[Since.css](./Since.css) only adapts the Rspress Note container.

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
`Layout.beforeDocContent`. Requirements at or below the recommended SDK
series show `Lynx x.y+` with the L icon. With release status enabled, higher
requirements show a star and an expandable capsule. Hover or focus shows
“Check availability” while the capsule is closed. The details compare
the required and current stable series and link to [Lynx releases](https://github.com/lynx-family/lynx/releases).
A version comparison alone cannot determine whether a particular platform
already offers the required SDK.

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

Scoped heap snapshots currently require QuickJS.

</Since>
```

Place the compact form immediately below the affected heading. The neutral capsule
is fully rounded. Requirements above the recommendation add a sparkle and
a disclosure chevron when release status is enabled. With children, `Since`
renders a Note-style block. Only the release explanation collapses.

The only author inputs are the required `since` string and optional children.
Both forms use the same validated site settings as the page indicator.
Rspress selects the output via `import.meta.env.SSG_MD`.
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
  showReleaseStatus: SITE_ROLE !== 'archive',
});
```

The plugin shares these settings with the theme through
`themeConfig.sdkVersioning` and uses the same `latestStable` for validation.
Both versions must be quoted `x.y` strings, and `baseline` must not exceed
`latestStable`. Omitting `baseline` displays every annotated version.

Updating the SDK dependency of the Current Guide promotes that SDK series as the recommended stable version for the documentation.

Set `LYNX_VERSION` to a final SDK release in `x.y.z` format, such as
`4.2.0`. Prerelease suffixes, build metadata, and leading zeros are not
accepted. `since` and `LATEST_STABLE_SDK` use the two-part series `x.y`.

On mainline, `current_version` is `next` and its matching `docs_link` is
`/`. Both mounts use the same [version.json](../../../docs/public/version.json).

```text
    LYNX_VERSION = "4.2.0"
              │
              ├── Install examples           4.2.0
              └── major.minor                4.2
                       ├── Guide label       4.2
                       └── SDK recommendation 4.2  ← optional override
                                │
                                ├── since: '4.1'   meets the requirement
                                └── since > 4.2    requires a newer SDK
```

Leave `LATEST_STABLE_SDK` unset during normal updates. If the recommendation
must temporarily differ from the pin, set this top-level field to a quoted
series such as `"4.1"`. It takes precedence for SDK notices only. Remove it
to resume automatic updates. Invalid overrides fail the build.

Outside mainline, the default remains the `version_number` of the single
`versions` entry with `type: "latest"`. This lets development builds preview
a dependency upgrade independently. Only publish site numbers with real
routes because older menus construct links from them.

`pluginSdkSince(docsRoot)` defaults to the host's `public/version.json`
under `docsRoot`, without the OSS baseline. Hosts with a different metadata
format can pass an explicit `latestStable` instead of `versionFile`.
The OSS site sets `baseline: '3.2'` in [rspress.config.ts](../../../rspress.config.ts).

`showReleaseStatus` defaults to `true`. Setting it to `false` keeps `Lynx x.y+`
and authored content, but removes the star, availability tooltip, expansion, and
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

The OSS [site config](../../../rspress.config.ts) enables `showReleaseStatus`
for every `SITE_ROLE` except `archive`. The plugin uses the same role
resolver with the version file supplied by its host; the host can set
`showReleaseStatus` independently.

| Site           | Declared home | Availability notices   |
| -------------- | ------------- | ---------------------- |
| Stable release | `/`           | Enabled                |
| Development    | `/next`       | Enabled                |
| Mainline       | `/`           | Enabled on both mounts |
| Frozen archive | `/x.y`        | Disabled               |

For a stable 4.3 site, `since: '4.3'` shows the ordinary minimum version.
`since: '4.4'` adds the availability notice in HTML and Markdown. Moving
the declared home from `/` to `/4.3` hides that notice while preserving
the version requirement. An override changes the comparison series only.
The build still validates archived metadata. Existing deployments stay
unchanged until rebuilt.

Downstream hosts can pass a `versionFile` from a pinned `main` revision or
the `latestStable` derived from it. Rebuild when that input changes. Code
snippets can still use the host's own install targets.

Switching production to `main` is a separate deployment decision. Before
cutover, verify that historical pages retain the dependencies, examples
and artifacts they need, including synced and generated documentation.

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
