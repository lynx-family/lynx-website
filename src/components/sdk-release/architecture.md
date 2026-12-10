# SDK release page architecture

The English and Chinese MDX pages own headings, anchors, and section order. They pass `series` to the four `SdkRelease*` sections exported through `@lynx`. Rspress owns page layout, outline and Markdown tools.

```mermaid
flowchart LR
  data["data/4.2.json"] --> vis["External visualization"]
  data --> select["parseSeries → selectSnapshot"]
  select --> project["toReleaseView"]
  layout["view-layout.ts · categories and labels"] --> project
  edges["constraints.ts · edge labels and grouping"] --> project
  project --> view["useRelease(series) · shared view and locale"]
  view --> overview["Overview"]
  view --> constraints["Constraints"]
  view --> variants["Variants → versionCohorts"]
  view --> artifacts["Artifacts → filterInventory → ArtifactTable"]
```

The [domain contract](./release-data-schema.md) knows no page groups, translated labels or HTML. Each publication owns its provisions. Two patches can have different package names, Pod members, or constraints without affecting each other. The portable schema describes JSON structure; `parseSeries` also checks identities, declaring versions, subspecs and platform consistency inside each snapshot.

`toReleaseView` projects a validated patch once outside React. The overview groups logical components by `family`, then by function. Third-party targets stay outside it. The inventory retains platform coordinates, bundled members and subspecs for each published version; referencing a package cannot add an inventory row. Version constraints show two decisions for the formal patch: what an Android host supplies for a feature, and which independently versioned ecosystem components each SDK module uses. Host selections link to their example; platform constraints link to their declaration or release pairing. Same-version SDK requirements appear with the matching SDK variant.

| Section     | Local state         | Projection                                                                                                                                        |
| ----------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview    | None                | SDK modules and independent ecosystem components, subdivided by function.                                                                         |
| Variants    | Selected track      | Runtime publications by platform, track and version. A missing development publication can fall back to a formal package with its actual version. |
| Constraints | None                | Source, relation, targets and version-specific evidence.                                                                                          |
| Artifacts   | Search and platform | Published versions, included capabilities and submission details. Full coordinates and subspecs remain searchable.                                |

`ReleaseParts.tsx` provides section roots, captions and controlled filters. HTML uses native disclosures for subspecs and submission evidence. In Markdown the controls are omitted and package details render inline to preserve table columns. Both renderers use the same facts and selectors. Check production output at `doc_build/releases.md` and `doc_build/zh/releases.md`.
