import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  createVersionContext,
  hasVersionBindings,
  parseDependencyVersions,
  transformVersionBindings,
} from './version-bindings.mjs';

/**
 * Resolve code bindings before every Rspress compiler, including node_md.
 * Paths are supplied by the consuming site, never inferred from this module.
 * @param {import('./rsbuild.mjs').VersionBindingsOptions} options
 * @returns {import('@rsbuild/core').RsbuildPlugin}
 */
export function pluginVersionBindings({
  versionFile,
  dependencyVersionsFile,
  literalDocuments = [],
}) {
  const inputs = [versionFile];
  if (dependencyVersionsFile !== undefined) inputs.push(dependencyVersionsFile);
  for (const file of [...inputs, ...literalDocuments]) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) {
      throw new Error('Version binding paths must be absolute');
    }
  }
  const inputFiles = inputs.map((file) => path.normalize(file));
  const [metadataFile, dependencyFile] = inputFiles;
  const literals = new Set(
    literalDocuments.map((file) => path.normalize(file)),
  );
  return {
    name: 'lynx-version-bindings',
    setup(api) {
      let snapshot;
      const inputErrors = new Map();
      function load(file, label, parse) {
        try {
          return parse(JSON.parse(readFileSync(file, 'utf8')));
        } catch (error) {
          inputErrors.set(
            file,
            new Error(`Cannot load ${label} ${file}: ${error.message}`, {
              cause: error,
            }),
          );
        }
      }
      async function refresh({ isWatch }) {
        // Do not yield between clearing and replacing the snapshot: another
        // watch compiler may already be running. A failed read leaves the
        // snapshot unset instead of retaining stale metadata.
        snapshot = undefined;
        inputErrors.clear();
        const bindings = dependencyFile
          ? load(dependencyFile, 'dependency versions', parseDependencyVersions)
          : undefined;
        const context = load(metadataFile, 'version metadata', (metadata) =>
          createVersionContext(metadata, bindings),
        );
        if (inputErrors.size === 0) snapshot = context;
        // Rejecting watchRun prevents Rspack from resuming its file watches.
        // Let dependent modules register both inputs before reporting errors.
        else if (!isWatch) throw inputErrors.values().next().value;
      }
      // Refresh before build/dev compilation, including watch rebuilds.
      // Environments share a replaceable reference to a frozen snapshot.
      // Overlapping watch cycles are not isolated: a later transform in an
      // earlier cycle may read a snapshot published by a newer refresh.
      api.onBeforeBuild(refresh);
      api.onBeforeDevCompile(refresh);
      api.transform(
        { test: /\.mdx?$/, order: 'pre' },
        ({
          code,
          resourcePath,
          resourceQuery,
          addDependency,
          addMissingDependency,
        }) => {
          if (
            new URLSearchParams(resourceQuery).has('raw') ||
            literals.has(path.normalize(resourcePath)) ||
            !hasVersionBindings(code)
          )
            return code;
          for (const file of inputFiles) {
            if (inputErrors.get(file)?.cause?.code === 'ENOENT')
              addMissingDependency(file);
            else addDependency(file);
          }
          if (inputErrors.size) throw inputErrors.values().next().value;
          if (!snapshot)
            throw new Error(
              'Version bindings require a build metadata snapshot',
            );
          const result = transformVersionBindings(resourcePath, code, snapshot);
          return result.map
            ? { code: result.code, map: result.map.toString() }
            : result.code;
        },
      );
    },
  };
}
