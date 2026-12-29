import { constraintViews } from './constraints';
import { text, type Text } from './messages';
import {
  platforms,
  type Platform,
  type Publication,
  type Snapshot,
  type Package,
} from './model';
import {
  cohortLabel,
  inventoryGroups,
  inventoryName,
  overviewCategories,
  packageDescription,
  shortCoordinate,
} from './view-layout';

type Version = Pick<Publication, 'version' | 'track' | 'source'>;
export type ArtifactView = {
  kind: 'package' | 'subspec' | 'bundled';
  name: string;
  displayName?: string;
  cohortLabel?: string;
  versions: Version[];
  description?: Text;
  subspecLists?: { versions: string[]; names: string[] }[];
  submissions?: { version: string; source: string }[];
};
export type CapabilityRow = {
  id: string;
  name: Text;
  artifacts: Partial<Record<Platform, ArtifactView[]>>;
};
export type InventoryGroup = { title: Text; rows: CapabilityRow[] };
export type Variant = 'formal' | 'development';
export type ReleaseView = ReturnType<typeof toReleaseView>;

function subspecLists(publications: Publication[]) {
  const lists: { versions: string[]; names: string[] }[] = [];
  for (const pub of publications) {
    const names = (pub.provides ?? [])
      .flatMap((p) => (p.kind === 'podSubspec' ? [p.name] : []))
      .sort();
    const list = lists.find(
      (l) =>
        l.names.length === names.length &&
        l.names.every((n, i) => n === names[i]),
    );
    if (list) list.versions.push(pub.version);
    else lists.push({ names, versions: [pub.version] });
  }
  return lists.some((l) => l.names.length) ? lists : undefined;
}

function inventoryRows(s: Snapshot) {
  const rows = new Map<string, CapabilityRow>();
  function cell(id: string, platform: Platform) {
    const row =
      rows.get(id) ??
      ({
        id,
        name: inventoryName(id, s.components[id]),
        artifacts: {},
      } as CapabilityRow);
    rows.set(id, row);
    return (row.artifacts[platform] ??= []);
  }
  for (const [packageId, pkg] of Object.entries(s.packages)) {
    if (!pkg.publications.length) continue;
    cell(pkg.componentId, pkg.platform).push({
      kind: 'package',
      name: pkg.coordinate,
      displayName: shortCoordinate(pkg),
      cohortLabel: cohortLabel(pkg, s.components[pkg.componentId]),
      versions: pkg.publications,
      description: packageDescription(pkg),
      subspecLists: subspecLists(pkg.publications),
      submissions: s.submissions.filter((e) => e.packageId === packageId),
    });
    for (const pub of pkg.publications)
      for (const item of pub.provides ?? []) {
        if (!item.componentId) continue;
        const entries = cell(item.componentId, pkg.platform);
        const kind = item.kind === 'bundled' ? 'bundled' : 'subspec';
        const name =
          item.kind === 'bundled'
            ? pkg.coordinate
            : `${pkg.coordinate}/${item.name}`;
        let entry = entries.find((e) => e.kind === kind && e.name === name);
        if (!entry) {
          entry = { kind, name, versions: [] };
          entries.push(entry);
        }
        entry.versions.push({
          version: pub.version,
          track: pub.track,
          source: item.kind === 'bundled' ? item.source : pub.source,
        });
      }
  }
  return rows;
}

const channels: Record<Package['registry'], string> = {
  mavenCentral: 'Maven Central',
  googleMaven: 'Google Maven',
  cocoaPodsSpecs: 'CocoaPods',
  cocoaPodsTrunk: 'CocoaPods',
  ohpm: 'OHPM',
  rubyGems: 'RubyGems',
  npm: 'npm',
};
function distribution(s: Snapshot) {
  const result = {} as Record<
    Platform,
    { channel: string; namespace?: { label: Text; value: string } }
  >;
  for (const platform of platforms) {
    const packages = Object.values(s.packages).filter(
      (p) => p.platform === platform && p.publications.length,
    );
    const groups = new Set(
      packages
        .filter((p) => p.registry === 'mavenCentral')
        .map((p) => p.coordinate.split(':')[0]),
    );
    result[platform] = {
      channel: [...new Set(packages.map((p) => channels[p.registry]))].join(
        ' / ',
      ),
      namespace: groups.size
        ? {
            label: text('Maven group', 'Maven 组名'),
            value: [...groups].join(', '),
          }
        : undefined,
    };
  }
  return result;
}

export function toReleaseView(s: Snapshot) {
  const rows = inventoryRows(s);
  const components = Object.entries(s.components).filter(
    ([, c]) => c.family !== 'external',
  );
  const inventory = inventoryGroups.flatMap(({ title, categories }) => {
    const visible = components.flatMap(([id, c]) =>
      categories.includes(c.category) && rows.has(id) ? [rows.get(id)!] : [],
    );
    return visible.length ? [{ title, rows: visible }] : [];
  });
  const overview = (['sdk', 'independent'] as const).flatMap((family) => {
    const groups = Object.entries(overviewCategories).flatMap(
      ([category, title]) => {
        const items = components
          .filter(([, c]) => c.family === family && c.category === category)
          .map(([id, c]) => ({
            id,
            name: id === 'processor' ? inventoryName(id, c) : text(c.name),
          }));
        return items.length ? [{ category, title, items }] : [];
      },
    );
    return groups.length ? [{ family, groups }] : [];
  });
  const engines = s.relationships.flatMap((r) => {
    if (r.kind !== 'pairsWith') return [];
    const id =
      'componentId' in r.to
        ? r.to.componentId
        : s.packages[r.to.packageId].componentId;
    return s.components[id].category === 'engine'
      ? [
          {
            name: s.components[id].name,
            version: r.requirement.version,
            platforms: r.platforms,
          },
        ]
      : [];
  });
  return {
    patch: s.patch,
    development: s.development,
    engines,
    overview,
    inventory,
    distribution: distribution(s),
    relationships: constraintViews(s),
  };
}
