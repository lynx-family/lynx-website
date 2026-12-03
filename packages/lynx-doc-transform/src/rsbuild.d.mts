import type { RsbuildPlugin } from '@rsbuild/core';

export interface VersionBindingContext {
  /** Absolute existing source directory. Physical roots cannot overlap. */
  root: string;
  /** Absolute path to this root's version metadata JSON file. */
  versionFile: string;
}

export interface VersionBindingsOptions {
  /** Absolute path to the consuming site's version metadata JSON file. */
  versionFile: string;
  /** Exact absolute document paths whose code examples stay literal. */
  literalDocuments?: readonly string[];
  /** Explicit source ownership; imported modules never inherit page context. */
  contexts?: readonly VersionBindingContext[];
}

export function pluginVersionBindings(
  options: VersionBindingsOptions,
): RsbuildPlugin;
