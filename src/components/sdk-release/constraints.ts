import { text } from './messages';
import type { Platform, Publication, Relationship, Snapshot } from './model';

type PlatformVersion = { value: string; source: string; declaration: string };
type Dependency = {
  from: string;
  to: string;
  versions: Partial<Record<Platform, PlatformVersion[]>>;
};
type Alignment = {
  from: string;
  version: string;
  track: Publication['track'];
  source: string;
  targets: string[];
};
type HostRule = Extract<Relationship, { kind: 'hostProvides' }>;

function declaring(s: Snapshot, from: HostRule['from']) {
  const pkg = s.packages[from.packageId];
  // parseSeries has verified both the publication and the named subspec.
  const publication = pkg.publications.find((v) => v.version === from.version)!;
  const member =
    from.subspec &&
    publication.provides?.find(
      (p) => p.kind === 'podSubspec' && p.name === from.subspec,
    );
  return {
    id: (member && member.componentId) || pkg.componentId,
    track: publication.track,
    coordinate: [pkg.coordinate, from.subspec].filter(Boolean).join('/'),
  };
}
function name(s: Snapshot, id: string) {
  const component = s.components[id];
  return component.category === 'element' && id !== 'xelement'
    ? `XElement / ${component.name}`
    : component.name;
}
function hostUse(s: Snapshot, id: string) {
  if (id === 'httpService')
    return text('Default HTTP service', '默认 HTTP 服务');
  if (id === 'imageService')
    return text('Default image service', '默认图片服务');
  return text(name(s, id));
}

/** Project the decisions a host makes, not the transitive dependency graph. */
export function constraintViews(s: Snapshot) {
  const hosts = s.relationships.flatMap((r) => {
    if (r.kind !== 'hostProvides' || !r.platforms.includes('Android'))
      return [];
    const from = declaring(s, r.from);
    return from.track === 'formal'
      ? [
          {
            feature: hostUse(s, from.id),
            coordinate: s.packages[r.to.packageId].coordinate,
            source: r.source,
            example: r.example,
          },
        ]
      : [];
  });
  const independent = new Map<string, Dependency>();
  const alignments = new Map<string, Alignment>();
  for (const r of s.relationships) {
    if (r.kind !== 'pairsWith' && r.kind !== 'requires') continue;
    const from =
      r.kind === 'pairsWith'
        ? {
            id: r.from.componentId,
            coordinate: s.components[r.from.componentId].name,
            track: 'formal' as const,
          }
        : declaring(s, r.from);
    const fromId = from.id;
    const toId =
      'componentId' in r.to
        ? r.to.componentId
        : s.packages[r.to.packageId].componentId;
    if (s.components[fromId].family !== 'sdk') continue;
    if (
      r.kind === 'requires' &&
      r.requirement.op === 'sameAsSource' &&
      s.components[toId].family === 'sdk'
    ) {
      const key = JSON.stringify([from.coordinate, r.from.version, r.source]);
      const row: Alignment = alignments.get(key) ?? {
        from: from.coordinate,
        track: from.track,
        version: r.from.version,
        source: r.source,
        targets: [],
      };
      row.targets.push(s.packages[r.to.packageId].coordinate);
      alignments.set(key, row);
      continue;
    }
    if (s.components[toId].family !== 'independent' || from.track !== 'formal')
      continue;
    const key = JSON.stringify([fromId, toId]);
    const row: Dependency = independent.get(key) ?? {
      from: name(s, fromId),
      to: s.components[toId].name,
      versions: {},
    };
    const value =
      r.kind === 'pairsWith'
        ? r.requirement.version
        : r.requirement.op === 'sameAsSource'
          ? r.from.version
          : (r.requirement.op === 'gte' ? '≥ ' : '') + r.requirement.version;
    const declaration = from.coordinate;
    for (const platform of r.platforms) {
      const entries = (row.versions[platform] ??= []);
      // The release pairing and a platform declaration can support the same
      // choice. Prefer the declaring package as the platform's evidence.
      const entry = entries.find((e) => e.value === value);
      if (!entry) entries.push({ value, source: r.source, declaration });
      else if (r.kind === 'requires')
        Object.assign(entry, { source: r.source, declaration });
    }
    independent.set(key, row);
  }
  return {
    hosts,
    independent: [...independent.values()],
    alignments: [...alignments.values()],
  };
}
