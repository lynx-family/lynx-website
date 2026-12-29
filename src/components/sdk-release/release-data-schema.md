# SDK release data contract · v2

Each SDK series has a [standalone JSON record](./data/4.2.json). It identifies components and their platform packages, records what each package version provides, and links version requirements to the sources that declare them. A publication records that a version was published; it does not guarantee that the version is still available to download.

The [JSON Schema](./data/series.schema.json) defines the fields, allowed values, and endpoint shapes for each relationship. The site's [reader](./model.ts) also checks uniqueness and resolves references within each snapshot. Other consumers can read the JSON offline without loading site code, looking up package names, or parsing translated text.

Compared with v1, v2 requires `family` on every component, adds the `googleMaven` registry, and introduces the `hostProvides` relationship. Read `example.version` for a version chosen by a host example and `requirement` for a declared constraint.

## Series and patch snapshots

```text
Series       { schemaVersion: 2, series, snapshots: Snapshot[] }
Snapshot     { patch, development?, releaseUrl,
               components: { [componentId]: Component },
               packages:   { [packageId]: Package },
               relationships: Relationship[], submissions: Submission[] }
Component    { name, category, family: "sdk" | "independent" | "external" }
Package      { componentId, platform, registry, coordinate, publications: Publication[] }
Publication  { version, track, source, provides?: Provision[] }
Provision    { kind: "bundled", componentId, source }
           | { kind: "podSubspec", name, componentId?, source }
Submission   { packageId, version, source }
```

- **Snapshots.** `series` is `x.y`; each `patch` is a unique `x.y.z` in that series. Append a complete snapshot for each new patch. Resolve older snapshots from their own data, without borrowing values from newer patches or guides. `development` identifies the corresponding SDK development version. It does not imply publication on every platform.
- **Identity.** Component and package IDs are opaque reference keys. A component has a canonical `name` and a `category` describing its function: `runtime`, `service`, `devtool`, `element`, `tool`, `engine`, or `library`. A package is unique by `(platform, registry, coordinate)`. Preserve the registry's full spelling and case in `coordinate`.
- **Publications.** Record an exact `version` once per package, with evidence of publication. Its `track` is `formal`, `development`, or `independent`; do not infer the track by comparing version strings. A package with `publications: []` can still be a dependency target. The empty array means this snapshot has no publication evidence for it.
- **Membership.** `family` describes the logical component, independently of a platform package's `track`. Use `sdk` for SDK modules, `independent` for separately versioned Lynx ecosystem components, and `external` for third-party dependencies. The overview shows the first two families. For example, AndroidX ViewPager2 uses `googleMaven`; a host's need for it does not make it a Lynx component.
- **Provisions.** `provides` belongs to a specific parent package version. `bundled` identifies a capability included in that package. `podSubspec` identifies a subspec that inherits the parent Pod's version; its original name, such as `Framework`, is sufficient. Neither provision creates a separate publication.
- **Evidence.** Each `source` is a public URL supporting the record that contains it. Use a registry record for a publication, a podspec or tagged source file for a provision, and the publishing job for a submission. A mutable registry page is a lookup point, not a permanent record of its contents on a given date.

## Relationships and version requirements

```text
Relationship { kind, platforms: Platform[], from, to, requirement?, example?, source }
from         { componentId } | { packageId, version, subspec? } | { examplePath }
to           { componentId } | { packageId }
requirement  { op: "eq" | "gte", version } | { op: "sameAsSource" }
example      { version, source }
```

| `kind`           | From → to                                                     | Meaning                                                                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pairsWith`      | Component → component or package                              | The release specifies an exact pairing (`eq`) for the listed platforms, such as the SDK with `PrimJS 4.2.1`.                                                                                                                                                             |
| `requires`       | Package version or subspec → package                          | The declaring package specifies an exact version (`eq`), a minimum (`gte`), or its own version (`sameAsSource`). For example, `XElement/SVG` requires `ServalSVG >= 0.0.17`.                                                                                             |
| `exampleUses`    | Repository-relative example path at the release tag → package | The example selects an exact version (`eq`). Android Explorer's choice of `serval_markdown 0.2.9` does not establish an SDK minimum.                                                                                                                                     |
| `doesNotDeclare` | Package version or subspec → package                          | The declaration contains no direct dependency on the target. This relationship has no `requirement` and makes no claim about transitive dependencies.                                                                                                                    |
| `hostProvides`   | Package version or subspec → package                          | A host using the feature must supply the target. `source` documents that responsibility; `example` gives a host's chosen version and its evidence. There is no `requirement`. A missing POM entry or an example dependency alone does not establish host responsibility. |

`platforms` must be nonempty and contain no duplicates. Each package endpoint must match the listed platform. The declaring version and any named subspec must resolve to the same publication. The required target version need not have a publication: the Android development SDK's POM requests the development JSSDK, which supports a `requires` edge only. Record separate edges when the applicable platforms, source, target, or constraint differ. Extend the contract for a new operator rather than approximating it with an existing one.

## Reading a series

This example uses plain JavaScript. `series` is the parsed JSON document and `patch` is the patch selected by the caller:

```js
const snapshot = series.snapshots.find((s) => s.patch === patch);
const published = Object.entries(snapshot.packages).flatMap(([id, pkg]) =>
  pkg.publications.map(({ version, track, source }) => ({
    id,
    component: snapshot.components[pkg.componentId].name,
    platform: pkg.platform,
    coordinate: pkg.coordinate,
    version,
    track,
    source,
  })),
);
```

An overview can join packages, provisions, and relationship endpoints by component ID. An artifact table enumerates publications and expands `provides` for each parent version. A variant view groups by platform, `track`, and actual version; a formal package shown alongside development packages keeps its formal version and track. A constraint diagram can draw each `from → to` edge with its kind, operator, and source. Consumers choose the ordering, grouping, translations, and interactions.

For example, the 4.2 OHPM job records development submissions for `@lynx/lynx` and `@lynx/lynx_devtool`. A version recorded only in `submissions` appears in package details, outside the published version groups. If publication evidence becomes available later, append a publication and retain the original submission. Removing all submissions must leave publication counts unchanged.

The record does not track live registry status, store a `pending` flag or review outcome, or require periodically updating statements that a version was unlisted on a particular date.
