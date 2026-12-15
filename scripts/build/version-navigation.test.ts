import assert from 'node:assert/strict';
import test from 'node:test';
import { versionNavigation } from '../../theme/version-navigation';

test('development pin and stable promotion can precede shared menu updates', () => {
  const dev = versionNavigation('next', '/next', '4.3.2');
  assert.equal(dev.role, 'development');
  assert.equal(dev.guideLabel, 'next');
  assert.equal(dev.series, '4.3');
  assert.equal(dev.menuSource, '/next/version.json');
  assert.deepEqual(dev.versions([]), ['next']);
  for (const number of ['4.3', '4.4']) {
    const stable = versionNavigation(number, '', `${number}.2`);
    assert.equal(stable.role, 'stable');
    assert.equal(stable.selected, number);
    assert.equal(stable.guideLabel, number);
    assert.equal(stable.menuSource, '/next/version.json');
    for (const entries of [
      ['next', '4.2'],
      ['next', number, number, '4.2'],
    ]) {
      assert.deepEqual(stable.versions(entries), ['next', number, '4.2']);
    }
  }
});

test('mainline selects current; archives always offer the next mount', () => {
  for (const numbers of [
    ['4.3', '4.2'],
    ['4.4', '4.3', '4.2'],
  ]) {
    const main = versionNavigation('next', '', '4.10.2');
    assert.equal(main.role, 'mainline');
    assert.equal(main.guideLabel, '4.10');
    assert.equal(main.selected, 'current');
    const archive = versionNavigation(numbers[0], `/${numbers[0]}`, '4.3.2');
    assert.equal(archive.role, 'archive');
    assert.equal(archive.selected, numbers[0]);
    assert.equal(main.menuSource, null);
    assert.equal(archive.menuSource, null);
    for (const entries of [
      numbers,
      ['next', ...numbers, 'next', '3.3', '3.2'],
    ]) {
      assert.deepEqual(main.versions(entries), ['current', ...numbers]);
      assert.deepEqual(archive.versions(entries), ['next', ...numbers]);
    }
  }
});
