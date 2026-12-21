import assert from 'node:assert/strict';
import test from 'node:test';
import { versionNavigation } from '../../theme/version-navigation';

test('development pin and stable promotion can precede shared menu updates', () => {
  const dev = versionNavigation('next', 'development', '4.3.2');
  assert.equal(dev.guideLabel, 'next');
  assert.equal(dev.series, '4.3');
  assert.equal(dev.menuSource, '/next/version.json');
  assert.deepEqual(dev.versions([]), ['next']);
  for (const number of ['4.3', '4.4']) {
    const stable = versionNavigation(number, 'stable', `${number}.2`);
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

test('mainline and archives offer the maintained guide from local menus', () => {
  for (const numbers of [
    ['4.3', '4.2'],
    ['4.4', '4.3', '4.2'],
  ]) {
    const main = versionNavigation('next', 'mainline', '4.10.2');
    assert.equal(main.guideLabel, '4.10');
    assert.equal(main.selected, 'current');
    const archive = versionNavigation(numbers[0], 'archive', '4.3.2');
    assert.equal(archive.selected, numbers[0]);
    assert.equal(main.menuSource, null);
    assert.equal(archive.menuSource, null);
    for (const entries of [
      numbers,
      ['next', ...numbers, 'next', '3.3', '3.2'],
    ]) {
      assert.deepEqual(main.versions(entries), ['current', ...numbers]);
      assert.deepEqual(archive.versions(entries), ['current', ...numbers]);
    }
  }
});

test('All versions opens the localized list on the intended mount', () => {
  for (const [current, role, mount, destination] of [
    ['4.3', 'stable', '', '/next'],
    ['next', 'development', '/next', '/next'],
    ['4.2', 'archive', '/4.2', ''],
    ['next', 'mainline', '', ''],
    ['next', 'mainline', '/next', '/next'],
  ] as const) {
    const menu = versionNavigation(current, role, '4.3.2');
    for (const lang of ['', '/zh']) {
      assert.equal(
        menu.allVersionsPath(lang, (path) => mount + path),
        `${destination}${lang}/versions`,
      );
    }
  }
});

test('switching preserves the article, language, query and fragment', () => {
  const origin = 'https://docs.example';
  const path = '/zh/guide/start/quick-start.html';
  const suffix = '?tab=ios#install';
  for (const [current, role, mount, target, destination] of [
    ['4.2', 'archive', '/4.2', 'current', ''],
    ['4.2', 'archive', '/4.2', '4.1', '/4.1'],
    ['4.3', 'stable', '', 'next', '/next'],
    ['next', 'mainline', '/next', '4.2', '/4.2'],
  ] as const) {
    const menu = versionNavigation(current, role, '4.3.2');
    const href = origin + mount + path + suffix;
    assert.equal(menu.switchVersionUrl(menu.selected, path, href), null);
    assert.equal(
      menu.switchVersionUrl(target, path, href),
      origin + destination + path + suffix,
    );
  }
});
