import assert from 'node:assert/strict';
import test from 'node:test';
import data from './data/4.2.json';
import { parseSeries, platforms, selectSnapshot } from './model';
import { filterInventory, matchesSubspec, versionCohorts } from './selectors';
import { toReleaseView } from './view-model';

const snapshot = selectSnapshot(parseSeries(data), '4.2.0'),
  view = toReleaseView(snapshot);
test('submissions change package details only; dev cohorts contain confirmed publications', () => {
  const withoutEvents = toReleaseView({ ...snapshot, submissions: [] });
  for (const p of platforms)
    for (const variant of ['formal', 'development'] as const)
      assert.deepEqual(
        versionCohorts(view, p, variant),
        versionCohorts(withoutEvents, p, variant),
      );
  const [dev, formal] = versionCohorts(view, 'HarmonyOS', 'development');
  assert.deepEqual(dev, {
    version: '4.2.0-dev',
    track: 'development',
    names: ['@lynx/lynx_base'],
  });
  for (const pkg of ['@lynx/lynx', '@lynx/lynx_devtool'])
    assert.ok(formal.names.includes(pkg));
  const [androidDev, androidFormal] = versionCohorts(
    view,
    'Android',
    'development',
  );
  assert.deepEqual(androidDev.names, [
    'lynx',
    'lynx-base',
    'lynx-gfx',
    'lynx-trace',
    'service-api',
  ]);
  assert.ok(androidFormal.names.includes('JSSDK'));
  assert.equal(androidFormal.names.filter((n) => n === 'XElement').length, 1);
  assert.deepEqual(
    versionCohorts(view, 'iOS', 'development').map((g) => g.version),
    ['4.2.0-dev'],
  );
  const details = filterInventory(
    view.inventory,
    'en',
    ['HarmonyOS'],
    '4.2.0-dev',
  )
    .flatMap((g) => g.rows)
    .flatMap((row) => row.artifacts.HarmonyOS ?? []);
  assert.deepEqual(
    details
      .filter((a) => a.submissions?.length)
      .map((a) => [a.name, a.versions.map((v) => v.version)]),
    [
      ['@lynx/lynx', ['4.2.0']],
      ['@lynx/lynx_devtool', ['4.2.0']],
    ],
  );
});
test('variant selection uses the declared track, even if an independent version spells the SDK version', () => {
  const s = structuredClone(snapshot);
  const p = s.packages['oh-base'];
  p.publications[0].track = 'independent';
  const groups = versionCohorts(toReleaseView(s), 'HarmonyOS', 'formal');
  assert.ok(
    groups.some(
      (g) =>
        g.track === 'independent' &&
        g.version === s.patch &&
        g.names.includes(p.coordinate),
    ),
  );
  assert.ok(
    groups
      .find((g) => g.track === 'formal')
      ?.names.every((n) => n !== p.coordinate),
  );
});
test('the inventory retains full coordinates, Pod inheritance and per-version provisions', () => {
  const find = (q: string, p: (typeof platforms)[number]) =>
    filterInventory(view.inventory, 'en', [p], q).flatMap((g) => g.rows);
  assert.deepEqual(
    find('org.lynxsdk.lynx:lynx-base', 'Android').map((r) => r.name.en),
    ['Base'],
  );
  const [parent, member] = find('lynxdevtool/lynxrecorder', 'iOS');
  assert.equal(member.id, 'recorder');
  assert.ok(
    matchesSubspec(parent.artifacts.iOS![0], 'lynxdevtool/lynxrecorder'),
  );
  assert.deepEqual(
    member.artifacts.iOS![0].versions,
    parent.artifacts.iOS![0].versions.map(({ track, version, source }) => ({
      track,
      version,
      source,
    })),
  );
  assert.equal(find('lynxdevtool/lynxrecorder', 'Android').length, 0);
  const [input] = find('input', 'HarmonyOS');
  assert.equal(input.artifacts.HarmonyOS![0].kind, 'bundled');
  assert.equal(input.artifacts.HarmonyOS![0].name, '@lynx/lynx');
  const s = structuredClone(snapshot);
  const pod = s.packages['ios-devtool'];
  pod.publications[1].provides = pod.publications[1].provides?.filter(
    (p) => p.componentId !== 'recorder',
  );
  const rows = toReleaseView(s).inventory.flatMap((g) => g.rows);
  assert.deepEqual(
    rows
      .find((r) => r.id === 'recorder')
      ?.artifacts.iOS![0].versions.map((p) => p.version),
    ['4.2.0'],
  );
  assert.equal(
    rows.find((r) => r.id === 'devtool')?.artifacts.iOS![0].subspecLists
      ?.length,
    2,
  );
});
test('overview membership is independent of package availability or being a dependency target', () => {
  const families = view.overview.map(
    (f) =>
      [f.family, f.groups.flatMap((g) => g.items.map((i) => i.id))] as const,
  );
  const members = new Map(families);
  assert.ok(members.get('sdk')?.includes('animax'));
  assert.deepEqual(
    members.get('independent')?.slice().sort(),
    [
      'primjs',
      'svgRenderer',
      'markdownRenderer',
      'textRenderer',
      'animaxRuntime',
    ].sort(),
  );
  for (const [, ids] of families)
    for (const id of [
      'mjRefresh',
      'refreshKernel',
      'androidxViewPager2',
      'okhttp',
      'fresco',
    ])
      assert.ok(!ids.includes(id));
  assert.ok(
    view.inventory.every((g) =>
      g.rows.every((r) => r.id !== 'markdownRenderer'),
    ),
  );
});
test('host declarations are conditional; neither a POM omission nor an example alone implies host responsibility', () => {
  const hosts = view.relationships.hosts;
  const refresh = hosts.find((h) => h.feature.en === 'XElement / Refresh')!;
  assert.equal(refresh.coordinate, 'androidx.viewpager2:viewpager2');
  assert.equal(refresh.example.version, '1.1.0');
  assert.ok(refresh.example.source.endsWith('.mdx'));
  assert.deepEqual(
    hosts
      .filter((h) => h.feature.en === 'XElement / Markdown')
      .map((h) => [h.coordinate, h.example.version]),
    [
      ['org.lynxsdk.lynx:serval_markdown', '0.2.9'],
      ['org.lynxsdk.lynx:lynxtextra', '0.2.0'],
    ],
  );
  assert.ok(
    hosts.some(
      (h) =>
        h.example.source.endsWith('/build.gradle') && h.source.endsWith('.mdx'),
    ),
  );
  const noHostRules = {
    ...snapshot,
    relationships: snapshot.relationships.filter(
      (r) => r.kind !== 'hostProvides',
    ),
  };
  assert.deepEqual(toReleaseView(noHostRules).relationships.hosts, []);
});
test('only SDK to independent constraints enter the baseline matrix with their original operator and evidence', () => {
  const { independent, alignments } = view.relationships;
  const svg = independent.find((r) => r.to === 'ServalSVG')!;
  assert.deepEqual(
    platforms.map((p) => svg.versions[p]?.map((v) => v.value)),
    [['0.0.2'], ['≥ 0.0.17'], ['0.0.3']],
  );
  assert.ok(svg.versions.iOS![0].source.endsWith('/XElement.podspec.json'));
  assert.ok(
    independent
      .find((r) => r.to === 'AnimaX runtime')
      ?.versions.Android?.some((v) => v.value === '1.0.1-alpha.12'),
  );
  assert.ok(
    !independent.find((r) => r.to === 'ServalMarkdown')?.versions.Android,
  );
  assert.ok(
    independent.every(
      (r) =>
        !['JSSDK', 'refresh-layout-kernel', 'MJRefresh', 'ViewPager2'].includes(
          r.to,
        ),
    ),
  );
  assert.ok(
    alignments.some(
      (a) =>
        a.version === snapshot.development && a.targets.includes('LynxDevtool'),
    ),
  );
});
