import type { RspressPlugin } from '@rspress/core';
import matter from 'gray-matter';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  canRenderPageSince,
  isPageSinceSource,
  parseSdkVersion,
  resolveSdkSince,
  resolveSiteRole,
  sdkSeriesFromPin,
  validateSdkVersioning,
  type SdkVersioning,
} from '../../src/lib/versioning';

/** Consume actual routes so excluded fragments never acquire page metadata. */
export async function validatePageSdkSince(
  files: string[],
  docsRoot: string,
  latestStable: unknown,
): Promise<void> {
  parseSdkVersion(latestStable, 'sdkVersioning.latestStable');
  const pairs = new Map<
    string,
    Map<string, { file: string; since: unknown }>
  >();
  const errors: string[] = [];

  for (const file of files) {
    const relativePath = path
      .relative(docsRoot, file)
      .split(path.sep)
      .join('/');
    if (!isPageSinceSource(relativePath)) continue;

    try {
      const { data } = matter(await readFile(file, 'utf8'), {
        engines: { javascript: () => ({}) },
      });
      if (data.since !== undefined && !canRenderPageSince(data.pageType)) {
        throw new Error('since requires a doc or doc-wide page layout');
      }
      resolveSdkSince(data.since, latestStable);

      const [locale, ...segments] = relativePath.split('/');
      const key = segments
        .join('/')
        .replace(/\.mdx?$/, '')
        .replace(/\/index$/, '');
      const pair = pairs.get(key) ?? new Map();
      pair.set(locale, { file, since: data.since });
      pairs.set(key, pair);
    } catch (error) {
      errors.push(`${file}: ${error instanceof Error ? error.message : error}`);
    }
  }

  for (const pair of pairs.values()) {
    const en = pair.get('en');
    const zh = pair.get('zh');
    if (en && zh && en.since !== zh.since) {
      errors.push(`${en.file} and ${zh.file}: since must match across locales`);
    }
  }
  if (errors.length) {
    throw new Error(`Invalid page SDK metadata:\n${errors.join('\n')}`);
  }
}

type SdkSincePluginOptions = Omit<SdkVersioning, 'latestStable'> &
  (
    | { versionFile?: string; latestStable?: never }
    | { latestStable: string; versionFile?: never }
  );

function readLatestStable(file: string): string {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read SDK version metadata ${file}: ${error}`);
  }
  const metadata = data && typeof data === 'object' ? data : {};
  if ('LATEST_STABLE_SDK' in metadata) {
    return parseSdkVersion(
      metadata.LATEST_STABLE_SDK,
      `${file}: LATEST_STABLE_SDK`,
    ).join('.');
  }
  const versions =
    'versions' in metadata && Array.isArray(metadata.versions)
      ? metadata.versions
      : [];
  const current =
    'current_version' in metadata ? metadata.current_version : undefined;
  const home = versions.find(
    (entry) => entry?.version_number === current,
  )?.docs_link;
  // Hosts without site identity metadata can still supply a marked release.
  if (
    typeof current === 'string' &&
    typeof home === 'string' &&
    resolveSiteRole(current, home) === 'mainline'
  ) {
    return sdkSeriesFromPin(
      'LYNX_VERSION' in metadata ? metadata.LYNX_VERSION : undefined,
      file,
    );
  }
  const latest = versions.filter((entry) => entry?.type === 'latest');
  if (latest.length !== 1) {
    throw new Error(
      `${file}: expected exactly one 'latest' release in versions`,
    );
  }
  return parseSdkVersion(
    latest[0].version_number,
    `${file}: latest release version_number`,
  ).join('.');
}

export function pluginSdkSince(
  docsRoot: string,
  { versionFile, latestStable, ...display }: SdkSincePluginOptions = {},
): RspressPlugin {
  if (versionFile !== undefined && latestStable !== undefined) {
    throw new Error('Supply versionFile or latestStable, not both');
  }
  const sdkVersioning = validateSdkVersioning({
    ...display,
    latestStable:
      latestStable === undefined
        ? readLatestStable(
            versionFile ?? path.join(docsRoot, 'public/version.json'),
          )
        : latestStable,
  });
  return {
    name: 'sdk-since',
    config(config) {
      return {
        ...config,
        themeConfig: { ...config.themeConfig, sdkVersioning },
      };
    },
    async routeGenerated(routes) {
      await validatePageSdkSince(
        routes.map((route) => route.absolutePath),
        docsRoot,
        sdkVersioning.latestStable,
      );
    },
  };
}
