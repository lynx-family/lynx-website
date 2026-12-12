import type { Locale } from './messages';
import type { Platform, Publication } from './model';
import type {
  ArtifactView,
  InventoryGroup,
  ReleaseView,
  Variant,
} from './view-model';

export type VersionCohort = {
  track: Publication['track'];
  version: string;
  names: string[];
};

export function versionCohorts(
  view: ReleaseView,
  platform: Platform,
  variant: Variant,
) {
  const groups = new Map<string, VersionCohort>();
  for (const { rows } of view.inventory)
    for (const row of rows)
      for (const entry of row.artifacts[platform] ?? []) {
        if (!entry.cohortLabel) continue;
        const preferred =
          variant === 'development' &&
          entry.versions.some((p) => p.track === 'development')
            ? 'development'
            : 'formal';
        for (const p of entry.versions.filter(
          (p) => p.track === preferred || p.track === 'independent',
        )) {
          const key = JSON.stringify([p.track, p.version]);
          const group: VersionCohort = groups.get(key) ?? {
            track: p.track,
            version: p.version,
            names: [],
          };
          if (!group.names.includes(entry.cohortLabel))
            group.names.push(entry.cohortLabel);
          groups.set(key, group);
        }
      }
  const order = { development: 0, formal: 1, independent: 2 };
  return [...groups.values()].sort((a, b) => order[a.track] - order[b.track]);
}

export function matchesSubspec(artifact: ArtifactView, query: string) {
  return (
    !!query &&
    !!artifact.subspecLists?.some((l) =>
      l.names.some((n) =>
        `${artifact.name}/${n}`.toLowerCase().includes(query),
      ),
    )
  );
}
export function filterInventory(
  inventory: InventoryGroup[],
  lang: Locale,
  platforms: readonly Platform[],
  query: string,
) {
  return inventory.flatMap((group) => {
    const rows = group.rows.filter((row) =>
      platforms.some((platform) =>
        (row.artifacts[platform] ?? []).some(
          (a) =>
            [
              group.title[lang],
              row.name[lang],
              a.name,
              ...a.versions.map((v) => v.version),
              ...(a.submissions ?? []).map((e) => e.version),
            ].some((s) => s.toLowerCase().includes(query)) ||
            matchesSubspec(a, query),
        ),
      ),
    );
    return rows.length ? [{ ...group, rows }] : [];
  });
}
