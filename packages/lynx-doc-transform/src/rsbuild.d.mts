import type { RsbuildPlugin } from '@rsbuild/core';

export interface VersionBindingsOptions {
  /** Absolute path to the consuming site's version metadata JSON file. */
  versionFile: string;
  /** Optional absolute path to the site's dependency version bindings JSON. */
  dependencyVersionsFile?: string;
  /** Optional absolute path to a consumer's overrides for independent versions. */
  dependencyVersionOverridesFile?: string;
  /** Exact absolute document paths whose code examples stay literal. */
  literalDocuments?: readonly string[];
}

export function pluginVersionBindings(
  options: VersionBindingsOptions,
): RsbuildPlugin;
