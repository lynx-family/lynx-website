# Theme and Component Design

This guide covers site UI under `src/` and `theme/`. It complements the
[contribution guide](../CONTRIBUTING.md), including its alias, media, and
downstream compatibility contracts.

## Visual Consistency

- Improve the existing design language before adding another visual variant.
  Reuse established typography, spacing, color, surface, and motion roles.
  A local improvement should make the next component easier to design.
- Add a border, background, shadow, icon, or animation only when it communicates
  hierarchy, state, or interaction. Prefer spacing and surface contrast over
  redundant outlines. Preserve light/dark balance, visible keyboard focus,
  readable contrast, and reduced-motion behavior.
- Separate platform identity, compatibility status, and interaction state.
  A platform color must not implicitly mean supported, selected, or disabled.
  Shared theme tokens define common roles; domain-specific styles implement
  their local presentation.

## Ownership and Naming

- Use lowercase kebab-case for every directory under `src/` and `theme/`,
  including nested asset directories. Start with a letter and separate words
  with single hyphens. Component names and filenames can keep PascalCase,
  as in `src/components/next-steps/NextSteps.tsx`.
- Keep the dependency direction from domain components toward shared identity
  data and rendering primitives. Shared primitives must not import page
  layouts, navigation state, or compatibility-table internals.
- Share stable platform-to-glyph mappings and canonical assets. Keep
  compatibility indicators, feature illustrations, and page-specific state in
  their owning domain. Reuse the renderer without creating one registry that
  mixes unrelated icon sets.
- Name components by their contract. A platform icon represents one platform;
  a group renders several. Use implementation names such as `MaskIcon` only
  for rendering primitives. Do not call a mask-backed element `Svg`.
- Keep helpers private until another real consumer needs them. A new folder
  or component does not automatically require a public barrel export or alias.
  Follow the existing alias and asset contracts when promoting shared code.
- Give callers a stable module entry that explicitly exports the names they
  use. For example, the theme imports `@/lib/versioning`; only that
  directory's `index.ts` needs to know where each rule lives. Inside the
  module, import sibling files directly to avoid cycles through the entry.
- Determine public API from the documented entry and its transitive exports,
  including downstream forwarding barrels. A directory-local `index.ts` is not
  automatically public. Conversely, a downstream deep import is a compatibility
  dependency even when it targets an internal implementation.

## Styles and Overrides

- Scope component rules with CSS Modules or an owning subtree. Only shared
  theme infrastructure may define site-wide tokens and resets. Importing a
  component barrel must not restyle an unrelated component.
- Give each overridable property one authority. For shared icon dimensions,
  CSS consumes `--icon-size` with a fallback; caller classes set that variable.
  Do not also set competing dimensions through utility classes or inline
  defaults. CSS Modules isolate selectors, not inherited custom properties.
- Keep domain defaults at the icon slot. When a composite component exposes a
  size override, use a domain-specific variable and map it to `--icon-size` at
  that slot. Avoid generic icon variables on `:root` or broad page containers.
- Document which element receives `className` and `style`. Distinguish
  container styling from icon-slot styling. Use inline values for dynamic
  data or explicit caller overrides, not fixed defaults that block CSS.
- Tailwind may assign the same CSS variable when the host scans that source.
  Do not depend on class-string order, `tailwind-merge` understanding module
  CSS, or incidental utility generation from another document.
- Preserve glyph proportions and optical alignment. Decorative icons stay
  hidden from assistive technology; controls retain an accessible name.
  Treat vendor prefixes as browser-support behavior and verify emitted CSS
  before changing compatibility diagnostics or build targets.

### Icon Layers and Size Contract

- `components/icons/MaskIcon.tsx` draws a decorative mask. Its `className` and
  `style` target the glyph element. `icons/_mask.scss` supplies the same drawing
  rules to CSS-owned icons, including compatibility indicators and VersionBadge.
  The renderer uses `currentColor`, centers and contains the glyph, and sets
  both standard and WebKit mask properties.
- `components/platform/PlatformIcon.tsx` represents one platform. The existing
  `platform/map-platform-id-to-glyph-name.ts` helper maps platform IDs, and
  `platform/assets/` owns the shared glyphs. Unknown IDs retain the Clay
  fallback. Platform identity colors live in `platform/platform-colors.ts`;
  status and chart colors remain local to their domains.
- Domains own labels, groups, status, and illustrations. `PlatformIconGroup`
  keeps the legacy navigation grouping; `PlatformTabs` owns navigation state;
  `FeatureIcon` selects Lynxtron feature illustrations. These components do not
  change the shared platform mapping.
- These modules are private implementation details, not new `@lynx` exports.
  Public badge/tab names and props remain unchanged. `PlatformTabs.className`
  targets its container; it does not target each glyph.

The renderer reads `--icon-size` without assigning a default on the element:
`width` and `height` both use `var(--icon-size, 1rem)`. A direct caller can set
that variable in its icon class, or use a typed style override for a dynamic
value. A composite component assigns it at the icon slot from its own variable,
for example `--icon-size: var(--platform-badge-icon-size, 0.9rem)`.

| Domain variable                                                  | Default                               |
| ---------------------------------------------------------------- | ------------------------------------- |
| `--platform-badge-icon-size`, `--version-badge-icon-size`        | `0.9rem`                              |
| `--platform-tabs-icon-size`                                      | `24px`; `20px` at narrow widths       |
| `--choice-tabs-platform-icon-size`                               | `13px`                                |
| `--compat-table-icon-size`                                       | `1rem`; `calc(1rem + 1px)` on desktop |
| `--api-status-cell-icon-size`                                    | `18px`; `16px` in the collapsed rail  |
| `--api-status-mini-icon-size`, `--api-status-page-icon-size`     | `11px`, `16px`                        |
| `--home-platform-icon-size`                                      | `18px`                                |
| `--lynxtron-feature-icon-size`, `--lynxtron-extension-icon-size` | `32px`, `20px`                        |
| `--platform-icon-group-size`                                     | `2rem`                                |

Set these variables on the relevant component container or a nearby wrapper.
Compact API Status list glyphs use `--api-status-item-icon-size` (`10px`).
Do not put generic `--icon-size` defaults on page roots. Tailwind v3 syntax
such as `[--icon-size:20px]` is valid in scanned source, but document MDX is not
part of the hosts' normal content globs. Documentation must not rely on a new
utility class being emitted.

### Steps Heading Hierarchy

Within each `Steps`, the shallowest direct heading level (H2–H6) defines
the primary steps. Use that level for every primary step. Deeper headings
such as global and local registration remain unnumbered subsections.
Write primary headings directly inside `Steps`. Imported fragments can
own complete procedures or supply body content.

Each independent procedure starts at 1. Nest `Steps` only for an ordered
subprocedure and use deeper headings for its steps. HTML keeps Rspress's
local counters (1, 2) in each group. `theme/steps.scss` uses `:has()` to
suppress markers on subsections. Browsers without `:has()` retain the
original Rspress numbering. The original HTML component receives unchanged
children, preserving both explicit anchors and generated heading IDs.

Page Markdown, Copy Markdown and `llms-full.txt` use parent prefixes
(`1.1.`, `1.2.`) to express nesting without the HTML layout. Rspress 2.2.0
passes Markdown strings interleaved with JSX to the SSG-MD branch of
`theme/Steps.tsx`. Parsing these together keeps inline JSX in its heading
and excludes headings inside quotes, lists and code blocks.

Run `node --test scripts/steps-markdown.integration.test.mjs` to check
HTML heading targets, Markdown hierarchy, body content and agreement
between page Markdown and `llms-full.txt` in a production build.

## React Component Style

- Prefer function components and Hooks for new or updated React components.
- Define props with an explicit `type` or `interface` and annotate the function
  parameters directly. Let TypeScript infer the return type unless a contract
  requires an explicit annotation. Do not annotate component implementations
  with `React.FC`, `React.FunctionComponent`, or equivalent aliases.
- Keep class components when a React API requires them, such as native error
  boundaries using `getDerivedStateFromError` or `componentDidCatch`. Preserve
  existing error handling when modernizing components.

## Theme route paths

Rspress configures the router with the build mount as its basename. At
`/next/zh/api/status`, `useLocation().pathname` is already `/zh/api/status`.
Keep that path intact when applying the host's canonical or blog prefix.

Algolia search hits contain absolute URLs. The Rspress Algolia plugin
first strips the origin, leaving a path such as `/next/zh/api/status`,
then calls `removeBase` to get `/zh/api/status`.

Rspress's built-in search uses the indexed `routePath` for each result,
optionally adding a heading anchor. That path already excludes the build
mount, so do not call `removeBase` on it.

## Guide version indicator

While the development site is separate, its Guide trigger reads `next`.
The selected `next` row explains which SDK series the guide examples use.
The stable and mainline triggers show the reference SDK series from the
installation pin (`LYNX_VERSION` of `4.10.2` gives `4.10`). Page and
section `since` labels express minimum requirements independently.
Other subsites keep their own identity.

[`resolveSiteRole`](./lib/versioning/site-role.ts) uses the local
`current_version` and its matching `docs_link`. The picker reads the resulting
`siteRouting.SITE_ROLE` from the host's [route config](../shared-route-config.ts).
Changing the Rspress mount or SDK pin does not change the role.

| Role        | Local site and home | Guide trigger        | Menu data         | All versions (English)          |
| ----------- | ------------------- | -------------------- | ----------------- | ------------------------------- |
| Stable      | `4.3` at `/`        | `4.3`                | Shared            | `/next/versions`                |
| Development | `next` at `/next`   | `next`               | Shared            | `/next/versions`                |
| Archive     | `4.3` at `/4.3`     | `4.3 · Archived`     | Frozen local list | `/versions`                     |
| Mainline    | `next` at `/`       | `4.3` on both mounts | Local list        | `/versions` on the viewed mount |

Shared menus fetch `/next/version.json` and always include the local site
once, even during promotion or an outage. Keep that endpoint, `/next/versions`
and the numbered routes available for already published pickers. **All versions**
opens in the reader's language: on mainline, for example, a Chinese preview page
opens `/next/zh/versions`, while the root build opens `/zh/versions`.

Both mainline mounts select **Current guide (4.3)** when the Guide uses SDK
4.3.x. Archives select their own number. In new archive builds, **Latest guide**
opens the same page at the root. Like switching to a numbered version, it keeps
the language, query and fragment. Already published archives keep their existing
links to `/next/`.

## Checks

Run both gates for changes under `src/` or `theme/`:

```bash
pnpm run typecheck
pnpm run lint:react
```

The [route fixture](../scripts/build/theme-route-metadata.test.mjs) checks
`useLocation().pathname` during static rendering and after hydration. To run
both locally, set `CHROME_BIN` to a Chrome executable and run
`node --test scripts/build/theme-route-metadata.test.mjs`. CI runs both.

`typecheck` uses the root `tsconfig.json` and checks the complete site program,
including `src`, `theme`, `docs`, `rspress.config.ts`, and TypeScript tests
in `scripts/build/`. It reads the
generated compatibility data produced by `pnpm install`; run `pnpm run prepare`
when that data is stale.

`lint:react` enforces duplicate-import consolidation, Hooks correctness, and
the React authoring rules in this guide for `src` and `theme`. Merge imports
from the same exact source while retaining local bindings and dependency
order. Separate TypeScript type/value imports and namespace/named imports
remain valid. Type correctness belongs to `typecheck`; see the
[ESLint guide](../scripts/lint/README.md) for the separate MDX gate.
This command does not replace documentation import, asset URL, or formatting
checks.

For navigation Markdown changes, run the production-build contract test:

```bash
node --test scripts/build/navigation-markdown.test.mjs
```

It checks NextSteps, ChoiceTabs, and tutorial navigation in page Markdown and
`llms-full.txt`, including title-only links, associated descriptions and
platform labels, current items without links, and English/Chinese URLs under a
non-root base. Test-owned navigation data keeps these assertions independent
of the default tutorial catalog, production translations, and HTML wrappers.

ChoiceTabs and TutorialTabs render the current item's title as plain text and
other titles as links, matching their HTML navigation behavior. This distinction
does not require a translated current-page label. The fixture changes the active
item between locales to check that selection follows the component's `active`
prop.

## Change Discipline

- Separate rendering-boundary fixes, entry-contract migrations, and unrelated
  stale-code cleanup into reviewable changes.
- Before deleting a component, distinguish an unused export from an unused
  module. Check documents, generated imports, internal consumers, and downstream
  usage. Preserve behavior that still belongs to the maintained replacement.
- Audit downstream authoring sources (`internal_docs`, `internal_shared_docs`,
  source, theme, and generators) as well as prepared `docs` and `sharedDocs`.
  Follow the actual resolver target: identical component names can refer to
  different implementations. Record the consumer revision and OSS pin.
- Keep public names, props, documented style overrides, and asset URLs stable
  while reorganizing internals. Check public assets separately from source
  imports; a consumer-owned component may still use OSS-provided assets.
- Validate the affected surfaces in light and dark appearances, at relevant
  breakpoints, and beside neighboring components. Build success alone does not
  establish visual equivalence.
