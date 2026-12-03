import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

import {
  createVersionContext,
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
  literalDocuments = [],
  contexts = [],
}) {
  for (const file of [
    versionFile,
    ...literalDocuments,
    ...contexts.flatMap(({ root, versionFile }) => [root, versionFile]),
  ]) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) {
      throw new Error('Version binding paths must be absolute');
    }
  }
  const scoped = contexts.map(({ root, versionFile }) => {
    // Rspack resolves symlinks to physical module paths by default.
    const resolved = realpathSync(root);
    if (!statSync(resolved).isDirectory())
      throw new Error(
        `Version binding context root must be a directory: ${root}`,
      );
    return { root: resolved, versionFile: path.normalize(versionFile) };
  });
  const contains = (root, file) => {
    const relative = path.relative(root, file);
    return (
      relative === '' ||
      (!path.isAbsolute(relative) &&
        relative !== '..' &&
        !relative.startsWith(`..${path.sep}`))
    );
  };
  for (let i = 0; i < scoped.length; i++) {
    for (const other of scoped.slice(i + 1)) {
      if (
        contains(scoped[i].root, other.root) ||
        contains(other.root, scoped[i].root)
      )
        throw new Error('Version binding context roots must not overlap');
    }
  }
  const defaultFile = path.normalize(versionFile);
  const metadataFiles = new Set([
    defaultFile,
    ...scoped.map(({ versionFile }) => versionFile),
  ]);
  const literals = new Set(
    literalDocuments.map((file) => path.normalize(file)),
  );
  return {
    name: 'lynx-version-bindings',
    setup(api) {
      let states = new Map();
      async function refresh({ isWatch }) {
        // Publish every context together without yielding to another compiler.
        // A failed read replaces that context with an error, never stale data.
        const next = new Map();
        for (const metadataFile of metadataFiles) {
          try {
            next.set(metadataFile, {
              snapshot: createVersionContext(
                JSON.parse(readFileSync(metadataFile, 'utf8')),
              ),
            });
          } catch (error) {
            next.set(metadataFile, {
              metadataError: new Error(
                `Cannot load version metadata ${metadataFile}: ${error.message}`,
                { cause: error },
              ),
            });
          }
        }
        states = next;
        // Rejecting watchRun prevents Rspack from resuming its file watches.
        // Dependent modules report watch errors after registering their inputs.
        if (!isWatch) {
          const failed = [...states.values()].find(
            ({ metadataError }) => metadataError,
          );
          if (failed) throw failed.metadataError;
        }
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
            !code.includes('{versionJson.')
          )
            return code;
          const metadataFile =
            scoped.find(({ root }) => contains(root, resourcePath))
              ?.versionFile ?? defaultFile;
          const { snapshot, metadataError } = states.get(metadataFile) ?? {};
          if (metadataError?.cause?.code === 'ENOENT')
            addMissingDependency(metadataFile);
          else addDependency(metadataFile);
          if (metadataError) throw metadataError;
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
