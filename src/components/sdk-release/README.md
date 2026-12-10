# SDK release records

Give a visualization [data/4.2.json](./data/4.2.json). Everything it needs to distinguish Lynx SDK modules, independently versioned ecosystem components and external libraries, expand package provisions and resolve sourced dependency edges is in that file. See the [v2 data contract](./release-data-schema.md), [portable JSON Schema](./data/series.schema.json) and [website architecture](./architecture.md).

Maintain one JSON file per SDK minor series. Append a complete snapshot for a new patch. Use the release tag, declaring package metadata and registry entries for that version. Keep spelling, case and version operators intact. A dependency-only package has an empty `publications` array. CI submissions have their own source and do not establish registry availability. The build never refreshes release data from the network.

The website displays the latest recorded patch by numeric version. A consumer may select an older snapshot by its exact `patch`. Register a new series in `use-release.ts` and reference its `series` from the English and Chinese MDX pages. Keep their section order and anchors aligned.

`model.ts` defines and validates the contract. After changing its shape, regenerate the portable schema from the repository root and run the regressions:

```sh
node --import tsx src/components/sdk-release/export-schema.ts
node --import tsx --test src/components/sdk-release/*.test.ts
```

Run the [site checks](../../../CONTRIBUTING.md#checks) and verify both generated Markdown pages, the variant switch, platform filters, package and subspec searches, and submission details.
