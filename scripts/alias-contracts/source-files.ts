/** Filesystem inputs for the initial OSS source checks, independent of provenance. */
import { existsSync, lstatSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { canonical, posix } from './corpus.js';

export const scriptFile = /\.(?:[cm]?[jt]s|[jt]sx)$/;
export const styleFile = /\.(?:css|scss|sass|less)$/;
export const within = (root: string, file: string): boolean =>
  file === root || file.startsWith(`${root}${path.sep}`);

/**
 * Unit membership is independent of source-area ownership and file type.
 * Physical roots stay anchored below the canonical checkout; canonicalizing
 * each root would let a redirected unit redefine the boundary it must obey.
 */
export function runtimeUnit(
  cwd: string,
  units: readonly string[],
  file: string,
  physical: boolean,
): string | undefined {
  return units.find((unit) =>
    within(
      path.resolve(physical ? canonical(cwd) : cwd, unit),
      physical ? canonical(path.resolve(cwd, file)) : path.resolve(cwd, file),
    ),
  );
}

/** Follow mounts without collapsing distinct lexical paths or consulting gitignore. */
export function sourceFiles(cwd: string, roots: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (file: string, ancestors: ReadonlySet<string>): void => {
    const absolute = path.resolve(cwd, file);
    // A missing root is normal before prepare; a dangling child is not.
    if (!existsSync(absolute))
      throw new Error(`${file}: missing source target`);
    const real = canonical(absolute);
    if (statSync(absolute).isDirectory()) {
      // Track the current recursion path, not a global visited set. Two mounts
      // of the same directory must both keep their lexical paths for policy;
      // only revisiting an ancestor is a cycle.
      if (ancestors.has(real)) throw new Error(`${file}: cyclic source mount`);
      const next = new Set([...ancestors, real]);
      for (const entry of readdirSync(absolute).sort())
        walk(posix(path.join(file, entry)), next);
    } else files.push(file);
  };
  for (const root of roots)
    // lstat sees dangling symlinks too; existsSync would silently skip them.
    if (lstatSync(path.resolve(cwd, root), { throwIfNoEntry: false }))
      walk(root, new Set());
  return files.sort();
}
