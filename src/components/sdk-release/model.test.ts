import assert from 'node:assert/strict';
import test from 'node:test';
import { toJSONSchema } from 'zod/mini';
import data from './data/4.2.json';
import portableSchema from './data/series.schema.json';
import {
  parseSeries,
  selectSnapshot,
  seriesSchema,
  type Snapshot,
} from './model';

test('the portable schema matches the reader and accepts the standalone 4.2 document', () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(toJSONSchema(seriesSchema, { reused: 'ref' }))),
    portableSchema,
  );
  const s = selectSnapshot(parseSeries(data), '4.2.0');
  assert.equal(
    Object.values(s.packages).flatMap((p) => p.publications).length,
    67,
  );
  assert.equal(s.submissions.length, 2);
});

test('invalid identities, origins and operators fail at the data boundary', () => {
  const run = (mutate: (s: Snapshot) => void) => {
    const series = parseSeries(data);
    mutate(series.snapshots[0]);
    return () => parseSeries(series);
  };
  assert.throws(
    run((s) => {
      s.packages.copy = s.packages['oh-lynx'];
    }),
    /Duplicate package/,
  );
  assert.throws(
    run((s) => {
      const p = s.packages['oh-lynx'];
      p.publications.push(p.publications[0]);
    }),
    /Duplicate publication/,
  );
  assert.throws(
    run((s) => {
      delete s.components.input;
    }),
    /Unknown component/,
  );
  assert.throws(
    run((s) => {
      s.submissions[0].packageId = 'missing';
    }),
    /Unknown package/,
  );
  function declaring(s: Snapshot) {
    return s.relationships.find(
      (r) => r.kind === 'requires' && 'subspec' in r.from,
    )!;
  }
  assert.throws(
    run((s) => {
      Object.assign(declaring(s).from, { version: 'not-recorded' });
    }),
    /declaring version/,
  );
  assert.throws(
    run((s) => {
      Object.assign(declaring(s).from, { subspec: 'not-provided' });
    }),
    /declaring subspec/,
  );
  assert.throws(
    run((s) => {
      declaring(s).platforms = ['Android'];
    }),
    /Platform mismatch/,
  );
  assert.throws(
    run((s) => {
      Object.assign(declaring(s), {
        requirement: { op: 'approx', version: '1' },
      });
    }),
  );
  assert.throws(
    run((s) => {
      Object.assign(s.submissions[0], { pending: true });
    }),
  );
});

test('numeric patch selection and references are isolated from newer snapshots', () => {
  const series = parseSeries(data);
  const original = selectSnapshot(series);
  for (const patch of ['4.2.10', '4.2.2'])
    series.snapshots.push({
      ...structuredClone(original),
      patch,
      components: {},
      packages: {},
      submissions: [],
      relationships: [],
    });
  const parsed = parseSeries(series);
  assert.equal(selectSnapshot(parsed).patch, '4.2.10');
  assert.deepEqual(selectSnapshot(parsed, '4.2.0'), original);
  assert.throws(() => selectSnapshot(parsed, '4.2.1'), /No snapshot/);
  series.snapshots[1].submissions.push(original.submissions[0]);
  assert.throws(() => parseSeries(series), /Unknown package/);
  series.snapshots.push(original);
  assert.throws(() => parseSeries(series), /Duplicate patch/);
});
