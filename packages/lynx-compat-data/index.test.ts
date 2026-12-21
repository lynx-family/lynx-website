import assert from 'node:assert/strict';
import { describe, expect, expectTypeOf, it } from 'vitest';
import apiFixture from './test/api.json';
import type {
  CompatStatement,
  Identifier,
  PlatformStatement,
  PlatformType,
  ReleaseStatement,
} from './types/types.js';

import {
  getSupportedPlatforms,
  isCompatStatement,
  isIdentifier,
  isPlatformName,
  isPlatformStatement,
  isPlatformStatus,
  isPlatformType,
  isReleaseStatement,
  isSimpleSupportStatement,
  isStatusBlock,
  isSupportBlock,
  isSupportStatement,
} from './index.js';

describe('Platform', () => {
  it('recognizes a platform statement and narrows its type', () => {
    const platform: unknown = { name: 'Sample', type: 'native', releases: {} };
    assert(isPlatformStatement(platform));
    expectTypeOf(platform).toEqualTypeOf<PlatformStatement>();
    expectTypeOf(platform.type).toEqualTypeOf<PlatformType>();
    expect(isPlatformStatement({})).toBe(false);

    expect(isPlatformType(platform.type)).toBe(true);
    expect(isPlatformName('clay_harmony')).toBe(true);
  });

  it('should validate release statement', () => {
    const release: unknown = { status: 'current' };
    assert(isReleaseStatement(release));
    expectTypeOf(release).toEqualTypeOf<ReleaseStatement>();
    expect(isPlatformStatus(release.status)).toBe(true);
  });
});

describe('API', () => {
  it('recognizes an identifier and narrows its compatibility statement', () => {
    const api: unknown = apiFixture.test.api;
    assert(isIdentifier(api));
    expectTypeOf(api).toEqualTypeOf<Identifier>();
    const compat = api.__compat;
    assert(isCompatStatement(compat));
    expectTypeOf(compat).toEqualTypeOf<CompatStatement>();
    expect(isStatusBlock(compat.status)).toBe(true);
    expect(isSupportBlock(compat.support)).toBe(true);
    expect(isSupportStatement(compat.support.android)).toBe(true);
    expect(isSimpleSupportStatement(compat.support.android)).toBe(true);
  });
});

describe('getSupportedPlatforms', () => {
  it('includes supported platforms and excludes unsupported and unknown ones', () => {
    const platforms = getSupportedPlatforms({
      support: {
        android: { version_added: '1.0' },
        ios: { version_added: false },
        harmony: { version_added: null },
        web_lynx: { version_added: true },
      },
    });
    expect(platforms.sort()).toEqual(['android', 'web_lynx']);
  });
});

describe('isStatusBlock', () => {
  it('accepts partial status with only experimental or only deprecated', () => {
    expect(isStatusBlock({ experimental: true })).toBe(true);
    expect(isStatusBlock({ deprecated: false })).toBe(true);
    expect(isStatusBlock({ experimental: true, deprecated: false })).toBe(true);
  });

  it('rejects an object with no known status key', () => {
    expect(isStatusBlock({})).toBe(false);
    expect(isStatusBlock({ foo: 1 })).toBe(false);
    expect(isStatusBlock({ standard_track: false })).toBe(false);
  });

  it('rejects objects that mix unknown keys in with known ones', () => {
    expect(isStatusBlock({ experimental: true, foo: 1 })).toBe(false);
  });

  it('rejects non-boolean values for known keys', () => {
    expect(isStatusBlock({ experimental: 'yes' })).toBe(false);
    expect(isStatusBlock({ deprecated: 1 })).toBe(false);
  });
});
