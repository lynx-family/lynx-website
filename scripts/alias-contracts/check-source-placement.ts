/**
 * Check documentation source placement before and after prepare, including
 * ignored/generated files. Standalone scripts/styles get syntax-role checks;
 * Markdown/MDX bodies retain document semantics and only imports are inspected.
 * The docs/_ai exception waives placement, not imports or producer provenance.
 * Provenance anchors the producer mount and checks scanned scripts/styles and
 * Markdown/MDX; other assets remain outside this initial check.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  documentationDependencies,
  relativeBoundaryTarget,
} from './boundary.js';
import { canonical, isRelativeRequest, resourcePath } from './corpus.js';
import { documentationSourceError } from './documentation-sources.js';
import { aliases, ossSourceAreas } from './registry.js';
import { scriptFile, sourceFiles, styleFile, within } from './source-files.js';
import { stylesheetDependency, stylesheetImports } from './stylesheets.js';

function legacyProducer(cwd: string): string {
  const require = createRequire(path.join(cwd, 'package.json'));
  // Locate the package directory independently of any exported file. A pnpm
  // whole-package link is valid; a linked manifest cannot redefine this root.
  const installed = require.resolve
    .paths('@lynx-js/skills-docs')
    ?.map((root) => path.join(root, '@lynx-js/skills-docs'))
    .find((root) => existsSync(path.join(root, 'package.json')));
  if (!installed)
    throw new Error('docs/_ai: legacy producer package is not installed');
  const packageRoot = canonical(installed);
  const manifestFile = require.resolve('@lynx-js/skills-docs/manifest.json');
  if (canonical(manifestFile) !== path.join(packageRoot, 'manifest.json'))
    throw new Error(
      'docs/_ai: legacy producer manifest has a symlink redirect',
    );
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  if (
    !manifest.sharedContent?.some(
      (mount: any) =>
        mount.source === 'content/_ai' && mount.destination === '_ai',
    )
  )
    throw new Error(
      'docs/_ai: legacy producer mount no longer exists; remove the placement debt',
    );
  const producer = path.join(packageRoot, 'content/_ai');
  if (canonical(producer) !== producer)
    throw new Error('docs/_ai: legacy producer mount has a symlink redirect');
  return producer;
}

export function checkSourcePlacement(cwd: string): {
  files: number;
  errors: string[];
} {
  const roots = ['sharedDocs'];
  if (
    lstatSync(path.join(cwd, 'docs'), { throwIfNoEntry: false }) &&
    !existsSync(path.join(cwd, 'docs'))
  )
    throw new Error('docs: missing source target');
  if (existsSync(path.join(cwd, 'docs')))
    roots.push(
      ...readdirSync(path.join(cwd, 'docs'))
        .filter((entry) => entry !== 'public')
        .map((entry) => `docs/${entry}`),
    );
  // Generated public example distributions are assets, not documentation
  // implementation. Still reject newly authored source hidden in public.
  const tracked = execFileSync(
    'git',
    ['ls-files', '-z', '--', 'docs/public', 'docs/_ai'],
    {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    },
  ).split('\0');
  const publicFiles = tracked.filter(
    (file) =>
      file.startsWith('docs/public/') && existsSync(path.join(cwd, file)),
  );
  const files = [...new Set([...sourceFiles(cwd, roots), ...publicFiles])]
    .filter(
      (file) =>
        scriptFile.test(file) || styleFile.test(file) || /\.mdx?$/.test(file),
    )
    .sort();
  const errors: string[] = [];
  let producer: string | undefined;
  for (const file of files) {
    try {
      const absolute = path.resolve(cwd, file);
      const content = readFileSync(absolute, 'utf8');
      // Public example distributions may contain executable assets. They must
      // not become a second component source tree through document imports.
      const dependencies = styleFile.test(file)
        ? stylesheetImports(file, content).map((entry) => {
            const dependency = stylesheetDependency(
              cwd,
              file,
              entry.specifier,
              aliases,
              entry.styleResolution,
            );
            if (dependency.relative && !dependency.target)
              throw new Error(
                `${file}:${entry.line}: stylesheet target does not resolve (${entry.specifier})`,
              );
            return {
              record: { ...entry, kind: 'import' as const, bindings: [] },
              specifier: dependency.specifier,
              resolved: dependency.target,
            };
          })
        : documentationDependencies(cwd, file, content);
      for (const { record, specifier, resolved } of dependencies) {
        const boundaryTarget = relativeBoundaryTarget(
          cwd,
          ossSourceAreas,
          {
            ...record,
            specifier,
            importer: file,
            boundary: 'documentation',
          },
          resolved ? [resolved] : [],
        );
        if (boundaryTarget !== undefined)
          errors.push(
            `${file}:${record.line}: documentation must not import runtime source through relative paths (${record.specifier})`,
          );
        if (!isRelativeRequest(specifier)) continue;
        const target = path.resolve(
          cwd,
          path.dirname(file),
          resourcePath(specifier),
        );
        const publicRoot = path.join(cwd, 'docs/public');
        if (
          [target, ...(resolved ? [resolved] : [])].some(
            (candidate) =>
              within(publicRoot, candidate) ||
              within(canonical(publicRoot), canonical(candidate)),
          )
        )
          errors.push(
            `${file}:${record.line}: documentation must not import public assets as modules`,
          );
      }
      // The only temporary directory exception. Producer additions are allowed
      // here; other documentation directories remain subject to placement policy.
      if (file.startsWith('docs/_ai/')) {
        // This is a source-placement exception, not a scan exclusion: import
        // checks above still ran. The retained producer checks establish that
        // each file is synchronized package output, rather than authored here.
        producer ??= legacyProducer(cwd);
        const source = path.join(producer, file.slice('docs/_ai/'.length));
        if (
          tracked.includes(file) ||
          canonical(absolute) !== path.join(canonical(cwd), file) ||
          canonical(source) !==
            path.join(canonical(producer), file.slice('docs/_ai/'.length)) ||
          !existsSync(source) ||
          !readFileSync(source).equals(readFileSync(absolute))
        ) {
          errors.push(
            `${file}: legacy exception requires the untracked producer mount, without edits or symlink redirects`,
          );
        }
        continue;
      }
      // MDX bodies/fragments keep document semantics. Producer provenance
      // above does not classify MDX expressions as standalone implementation.
      if (/\.mdx?$/.test(file)) continue;
      const error = documentationSourceError(file, content);
      if (error) errors.push(`${file}: ${error}`);
    } catch (error) {
      errors.push(`${file}: ${(error as Error).message}`);
    }
  }
  return { files: files.length, errors };
}

export function runSourcePlacementCli(cwd = process.cwd()): number {
  try {
    const result = checkSourcePlacement(cwd);
    if (result.errors.length) console.error(result.errors.join('\n'));
    else
      console.log(
        `Source placement passed (${result.files} documentation source files).`,
      );
    return result.errors.length ? 1 : 0;
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  }
}

if (
  process.argv[1] &&
  canonical(process.argv[1]) === canonical(fileURLToPath(import.meta.url))
)
  process.exitCode = runSourcePlacementCli();
