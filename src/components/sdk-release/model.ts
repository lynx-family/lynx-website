import * as z from 'zod/mini';

export const platforms = ['Android', 'iOS', 'HarmonyOS'] as const;
export type Platform = (typeof platforms)[number];
const platform = z.enum(platforms);
const string = z.string().check(z.minLength(1));
const source = z.url({ protocol: /^https?$/ });
const obj = z.strictObject;
const componentRef = obj({ componentId: string });
const packageRef = obj({ packageId: string });
const declaringPackage = obj({
  packageId: string,
  version: string,
  subspec: z.optional(string),
});
const eq = obj({ op: z.literal('eq'), version: string });
const applies = { platforms: z.array(platform).check(z.minLength(1)), source };
const relationship = z.discriminatedUnion('kind', [
  obj({
    ...applies,
    kind: z.literal('pairsWith'),
    from: componentRef,
    to: z.union([componentRef, packageRef]),
    requirement: eq,
  }),
  obj({
    ...applies,
    kind: z.literal('requires'),
    from: declaringPackage,
    to: packageRef,
    requirement: z.union([
      eq,
      obj({ op: z.literal('gte'), version: string }),
      obj({ op: z.literal('sameAsSource') }),
    ]),
  }),
  obj({
    ...applies,
    kind: z.literal('doesNotDeclare'),
    from: declaringPackage,
    to: packageRef,
  }),
  obj({
    ...applies,
    kind: z.literal('hostProvides'),
    from: declaringPackage,
    to: packageRef,
    example: obj({ version: string, source }),
  }),
  obj({
    ...applies,
    kind: z.literal('exampleUses'),
    from: obj({
      examplePath: string.check(
        z.regex(/^(?!\/|.*(?:^|\/)\.\.(?:\/|$)|\w+:)[^\\]+$/),
      ),
    }),
    to: packageRef,
    requirement: eq,
  }),
]);
const provision = z.discriminatedUnion('kind', [
  obj({ kind: z.literal('bundled'), componentId: string, source }),
  obj({
    kind: z.literal('podSubspec'),
    name: string,
    componentId: z.optional(string),
    source,
  }),
]);
const publication = obj({
  version: string,
  track: z.enum(['formal', 'development', 'independent']),
  source,
  provides: z.optional(z.array(provision)),
});
const snapshot = obj({
  patch: z.string().check(z.regex(/^\d+\.\d+\.\d+$/)),
  development: z.optional(string),
  releaseUrl: source,
  components: z.record(
    string,
    obj({
      name: string,
      family: z.enum(['sdk', 'independent', 'external']),
      category: z.enum([
        'runtime',
        'service',
        'devtool',
        'element',
        'tool',
        'engine',
        'library',
      ]),
    }),
  ),
  packages: z.record(
    string,
    obj({
      componentId: string,
      platform,
      registry: z.enum([
        'mavenCentral',
        'googleMaven',
        'cocoaPodsSpecs',
        'cocoaPodsTrunk',
        'ohpm',
        'rubyGems',
        'npm',
      ]),
      coordinate: string,
      publications: z.array(publication),
    }),
  ),
  relationships: z.array(relationship),
  submissions: z.array(obj({ packageId: string, version: string, source })),
});
export const seriesSchema = obj({
  schemaVersion: z.literal(2),
  series: z.string().check(z.regex(/^\d+\.\d+$/)),
  snapshots: z.array(snapshot),
});
export type Snapshot = z.infer<typeof snapshot>;
export type Component = Snapshot['components'][string];
export type Package = Snapshot['packages'][string];
export type Publication = z.infer<typeof publication>;
export type Relationship = z.infer<typeof relationship>;

function unique(values: string[], context: string) {
  if (new Set(values).size !== values.length)
    throw new Error(`Duplicate ${context}`);
}

/** Verify identities within each patch; requirements do not imply target publications. */
export function parseSeries(input: unknown) {
  const series = seriesSchema.parse(input);
  unique(
    series.snapshots.map((s) => s.patch),
    'patch',
  );
  for (const s of series.snapshots) {
    if (!s.patch.startsWith(`${series.series}.`))
      throw new Error(`Patch ${s.patch} outside series ${series.series}`);
    function component(id: string) {
      if (!Object.prototype.hasOwnProperty.call(s.components, id))
        throw new Error(`Unknown component ${id} in ${s.patch}`);
    }
    function pkg(id: string) {
      if (!Object.prototype.hasOwnProperty.call(s.packages, id))
        throw new Error(`Unknown package ${id} in ${s.patch}`);
      return s.packages[id];
    }
    const packages = Object.values(s.packages);
    unique(
      packages.map((p) =>
        JSON.stringify([p.platform, p.registry, p.coordinate]),
      ),
      'package identity',
    );
    for (const p of packages) {
      component(p.componentId);
      unique(
        p.publications.map((v) => v.version),
        `publication in ${p.coordinate}`,
      );
      for (const v of p.publications) {
        const provisions = v.provides ?? [];
        unique(
          provisions.map((item) =>
            item.kind === 'bundled'
              ? `bundled:${item.componentId}`
              : `pod:${item.name}`,
          ),
          `provision in ${p.coordinate}@${v.version}`,
        );
        for (const item of provisions) {
          if (item.componentId !== undefined) component(item.componentId);
          if (
            item.kind === 'podSubspec' &&
            (p.platform !== 'iOS' ||
              !['cocoaPodsSpecs', 'cocoaPodsTrunk'].includes(p.registry))
          )
            throw new Error(`Subspec on non-Pod ${p.coordinate}`);
        }
      }
    }
    for (const event of s.submissions) pkg(event.packageId);
    for (const rule of s.relationships) {
      unique(rule.platforms, 'relationship platform');
      for (const endpoint of [rule.from, rule.to]) {
        if ('componentId' in endpoint) component(endpoint.componentId);
        if (!('packageId' in endpoint)) continue;
        const p = pkg(endpoint.packageId);
        if (rule.platforms.some((platform) => platform !== p.platform))
          throw new Error(`Platform mismatch for ${p.coordinate}`);
      }
      if ('version' in rule.from) {
        const { packageId, version, subspec } = rule.from;
        const p = s.packages[packageId];
        const v = p.publications.find((v) => v.version === version);
        if (!v)
          throw new Error(
            `Unknown declaring version ${p.coordinate}@${version}`,
          );
        if (
          subspec &&
          !v.provides?.some(
            (item) => item.kind === 'podSubspec' && item.name === subspec,
          )
        )
          throw new Error(
            `Unknown declaring subspec ${p.coordinate}/${subspec}`,
          );
      }
    }
  }
  return series;
}

/** The page shows the latest recorded numeric patch; consumers may pin a patch. */
export function selectSnapshot(
  series: ReturnType<typeof parseSeries>,
  patch?: string,
): Snapshot {
  const selected =
    patch === undefined
      ? [...series.snapshots].sort((a, b) =>
          b.patch.localeCompare(a.patch, 'en', { numeric: true }),
        )[0]
      : series.snapshots.find((s) => s.patch === patch);
  if (!selected) throw new Error(`No snapshot for ${patch ?? series.series}`);
  return selected;
}
