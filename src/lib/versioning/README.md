# Sharing route defaults across hosts

Design proposal for [#2085](https://github.com/lynx-family/lynx-website/issues/2085).
The role rule already lives in [resolveSiteRole](./site-role.ts). The proposal
covers the five values derived from version metadata in the
[OSS route adapter](../../../shared-route-config.ts).

## Why a portable import can still give different answers

Today each host can bind the same import to its own implementation.
Updating shared source leaves a copied normalization rule in place.
Conversely, adding one named import in the theme can break a build before
the host has updated its copy. These changes need different review paths.

```text
Today (arrows show data flow in OSS)

host version.json ──┬── @version-data ── picker, VersionTable, version resolver
                    ├── versionFile ──── version bindings and SDK plugin
                    └── shared-route-config.ts
                         local lookups, prefix and blog rules, subsite data
                          ├── @route-config ── shared src and theme
                          ├── direct ───────── Rspress and redirect generator
                          └── shared-og-config.ts
                               ├── @og-config ── OgHead
                               └── direct ────── Rspress and OG generator

resolveSiteRole ── route adapter, picker logic and SDK plugin
```

The [alias contract](../../../scripts/alias-contracts/README.md) covers
ownership and resolution. Keep all three entries exact in Rspress (`$`)
and TypeScript (no wildcard). Each host binds its own files. An ordered
resolver fallback cannot fill in missing exports.

There is a useful precedent in [site translations](../../hooks/site-i18n.ts).
The key type and [hook](../../hooks/use-i18n.ts) travel with shared source.
Rspress reads the host's composed root `i18n.json`. A
[relocation test](../../../scripts/alias-contracts/runtime-hooks.test.ts)
checks that the data satisfies the type when mounted elsewhere. Reuse that
separation and test pattern. Translations can replace individual strings.
Replacing one resolved prefix independently can invalidate several routes.

## Current ownership and direct consumers

Paths below omit extensions. The first five exports are the proposed scope.
Keep every existing name, including those without a tracked OSS caller.
The table lists production imports at the time of the proposal.

| Route export                                                                                | Source or rule                                   | Direct readers                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_BASE`                                                                                 | Host's matching `docs_link`, verbatim            | `rspress.config`                                                                                                                                                                              |
| `SITE_ROLE`                                                                                 | Shared role rule on current version and raw home | `rspress.config`                                                                                                                                                                              |
| `SITE_BASE_PREFIX`                                                                          | Home formatted for joining rooted paths          | `theme/VersionIndicator`, `shared-og-config`, `netlify/shared-page-redirects`                                                                                                                 |
| `BLOG_BASE`                                                                                 | Developing home formatted the same way           | `src/lib/utils`, `src/hooks/use-canonical-latest-blog`, `theme/index`                                                                                                                         |
| `BLOG_IS_CROSS_VERSION`                                                                     | Inequality of the two prefixes                   | `src/hooks/use-canonical-latest-blog`, `theme/index`, `theme/hooks/use-blog-btn-dom`                                                                                                          |
| `SubsiteConfig`                                                                             | Host catalog type                                | `theme/api-subsites`, `theme/subsite-ui`                                                                                                                                                      |
| `SUBSITES_CONFIG`                                                                           | Host catalog                                     | `theme/AfterNavTitle`, `theme/api-subsites`, `shared-og-config`                                                                                                                               |
| `CORE_SUBSITES`                                                                             | Enabled internal entries                         | `theme/api-subsites`, `theme/SubsiteRow`                                                                                                                                                      |
| `ECOSYSTEM_SUBSITES`                                                                        | External entries                                 | None found                                                                                                                                                                                    |
| `DROPDOWN_CORE`, `DROPDOWN_JS_FRAMEWORK`, `DROPDOWN_COMMUNITY`, `DROPDOWN_NATIVE_FRAMEWORK` | Top-level entries by category                    | `theme/AfterNavTitle`                                                                                                                                                                         |
| `getSubItems`                                                                               | Children by parent                               | `theme/AfterNavTitle`                                                                                                                                                                         |
| `SHARED_SIDEBAR_PATHS`                                                                      | Internal entry values                            | `theme/BeforeSidebar`                                                                                                                                                                         |
| `QUICK_START_PATH`                                                                          | Host destination                                 | `theme/SubsiteRow`, `netlify/shared-page-redirects`                                                                                                                                           |
| `getUrlPathPrefix`                                                                          | First segment after optional zh                  | None found                                                                                                                                                                                    |
| `getLangPrefix`                                                                             | Empty for en, otherwise slash plus language      | `theme/{AfterNavTitle,BeforeSidebar,SubsiteRow,VersionIndicator}`, `src/components/{NextSteps/Step,home-comps/features/index,tutorial-tabs/{TutorialShowcase,TutorialSwitcher,TutorialTabs}}` |

There are also source and test dependencies. The
[UI route check](../../../scripts/ci/check-lynx-ui-routes.mjs) reads the
adapter text for UI paths. Navigation Markdown tests bind the adapter and
home badge tests stub the blog pair. Leave the catalog in place.

- **OG** uses the declared prefix for `OG_BASE` and looks up cover labels
  in the catalog. The host owns origin, artwork and cover selection.
  `OgHead` removes the actual mount before calling `selectOg` and uses
  `OG_BASE`, `ogAbsolute` and `getCover` for published metadata.
  The generator and templates use the same host module.
- **Build** uses `OG_SITE_ORIGIN` for publication, defaults Rspress
  `base` to `SITE_BASE` and sets `showReleaseStatus` from `SITE_ROLE`
  in OSS. Host settings, plugin options, output paths and redirects stay
  local. The SDK plugin retains its own metadata fallback and overrides.
- **Navigation** currently uses the blog comparison for both navigation
  and RSS fetching. It cannot tell whether two mounts serve different
  content. Preserve that behavior here. The picker already calls
  `resolveSiteRole` with local metadata and the declared prefix restored
  to a home. It needs no new host import.

## Options

| Approach                                           | Benefit                                                        | Cost                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Share small helpers and keep orchestration local   | Each host can migrate one expression at a time                 | Hosts still repeat lookup order, validation and the cross-version comparison                          |
| Resolve the five related values together           | One decision per input, existing exports, independent adoption | Each host must opt in once and keep its named export list                                             |
| Replace host exports with a single settings object | Future fields could be read through one entry                  | A new mandatory binding or dual readers during rollout, plus migration of unrelated subsite consumers |

Use the second approach. The unit of reuse is the decision that must stay
consistent. No shared Rspress preset, new alias or generic config merge is
needed.

```text
Proposed (repeat for each host)

host metadata + optional blog home
                 │
                 ▼
     resolveRouteConfig in src/lib/versioning
     validate selected inputs → resolveSiteRole and derive prefixes → compare
                 │
                 ▼
     host shared-route-config.ts + local catalog and helpers
          ├── unchanged @route-config → shared runtime
          ├── declared prefix + catalog → host OG → @og-config → OgHead
          └── default home + role → host Rspress ← host build settings
```

Export the function and input types through the existing versioning entry.
Inside the module import the sibling role function directly. Keep this
dependency graph free of host aliases, JSON imports, environment reads,
Node APIs, React and reverse imports through the entry. Only adapters load
host data. Use the same local metadata revision for the adapter,
`@version-data` and build plugins.

## Proposed input contract

The metadata type describes the subset read by routing. The host can keep
SDK pins and other fields in the same file. The result uses the existing
[SiteRole](./site-role.ts) type.

```ts
type RouteMetadata = {
  current_version: string;
  versions: readonly {
    version_number: string;
    docs_link?: string;
    type?: string;
  }[];
};

type RouteOverrides = { blogHome?: string };

declare function resolveRouteConfig(
  metadata: RouteMetadata,
  overrides?: RouteOverrides,
): Readonly<{
  SITE_BASE: string;
  SITE_ROLE: SiteRole;
  SITE_BASE_PREFIX: string;
  BLOG_BASE: string;
  BLOG_IS_CROSS_VERSION: boolean;
}>;
```

1. Require a nonempty current version and the first matching entry's
   nonempty home. Preserve the raw home for `SITE_BASE` and role selection.
   A blog override cannot repair missing identity.
2. With no override, require the first `developing` entry's home as today.
   A supplied `blogHome` replaces only that lookup. Accept a rooted site
   path such as `/` or `/news/`, excluding origins, query strings and
   fragments. Reject an empty override. Use `/` to request root.
3. Only after validation, map `/` to `''` and remove one trailing slash
   on other paths. Compare the resulting prefixes. Read only the declared
   option and construct the result explicitly. Never spread caller data
   over derived values, even when TypeScript accepts extra properties.

Proposed OSS adapter excerpt, leaving the other exports untouched.

```ts
import metadata from './docs/public/version.json';
import { resolveRouteConfig } from './src/lib/versioning';

export const {
  SITE_BASE,
  SITE_ROLE,
  SITE_BASE_PREFIX,
  BLOG_BASE,
  BLOG_IS_CROSS_VERSION,
} = resolveRouteConfig(metadata);
```

Synthetic second host with shared source mounted at `src/oss`. The host
chooses the physical import path and keeps its own catalog and build.
Here the blog lives at `/blog` under root even on a numbered site.

```ts
import metadata from './public/version.json';
import { resolveRouteConfig } from './src/oss/lib/versioning';

export const {
  SITE_BASE,
  SITE_ROLE,
  SITE_BASE_PREFIX,
  BLOG_BASE,
  BLOG_IS_CROSS_VERSION,
} = resolveRouteConfig(metadata, { blogHome: '/' });
```

## Compatibility and acceptance

A host with a copied adapter keeps its current behavior on sync. Once it
adopts the resolver, fixes and defaults behind existing names travel with
the pin. A new return field does **not** become a named export automatically.
For a new shared behavior, first check whether existing inputs suffice.
If shared consumers need a new host binding, identify it in the PR,
validate the exact candidate pin and land support in each host before
importing it in shared code.

Keep the implementation in one change covering the resolver, OSS adapter,
focused tests, CI test invocation and module documentation. Include these
checks in review.

- Typecheck minimal metadata and an override with `satisfies`. Reject
  literal role, prefix and build overrides with negative type tests.
  Compile representative shared readers against a legacy adapter that
  lacks `SITE_ROLE` and a relocated adapter with distinct local metadata.
  Bind the real aliases for web, HTML SSG, Markdown SSG and TypeScript.
- Check `next` at `/next` and `/`, and `4.3` at `/` and `/4.3`.
  Assert raw home, role and normalized prefix. On stable, changing the blog
  from `/next/` to `/` must change the pair from `('/next', true)` to
  `('', false)`. Cover missing current and developing links, explicit
  root without a developing entry, invalid overrides and trailing slashes.
- Compare current OSS exports and generated links before and after.
  Run alias and runtime checks, SDK and picker tests, prepare and build.
  In the consumer, compare local lookups, exports and special cases before
  opting in. Verify mount paths, metadata shape, blog and feed destinations,
  OG covers and local build options against the candidate revision.
  Synthetic fixtures cannot establish consumer adoption.

For [#2088](https://github.com/lynx-family/lynx-website/issues/2088), two
revisions of main may publish on different schedules. Both declare `next`
at `/` and resolve to mainline. Their actual bases can be `/` and `/next/`.
Each build reads its own metadata for the role and SDK recommendation. Today OSS still sets
`base: SITE_BASE`. Dual builds require separate deployment work.

Leave navigation to [#2040](https://github.com/lynx-family/lynx-website/issues/2040).
New archives after cutover should target `/` for Latest guide. Keep existing
`/next/` links and `/next/version.json` working. Section redirects
([#2087](https://github.com/lynx-family/lynx-website/issues/2087)), asset
retention, publication cadence and SDK policy remain outside this change.
