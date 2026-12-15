/** Gate 3's relative-path policy, also used by the documentation-only entry. */
import { existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  canonical,
  isRelativeRequest,
  lexicalBoundary,
  parseImports,
  portableBoundary,
  posix,
  resourcePath,
  type ImportRecord,
} from './corpus.js';
import { ossSourceAreas } from './registry.js';
import type { SourceArea } from './types.js';

/**
 * Preserve lexical prohibitions even when a resolver redirects the request.
 * Resolved filesystem paths additionally cover mounts, symlinks and missing leaves.
 * Returning one target keeps environment probes from multiplying occurrences.
 */
export function relativeBoundaryTarget(
  cwd: string,
  areas: readonly SourceArea[],
  record: Pick<
    ImportRecord,
    'importer' | 'specifier' | 'boundary' | 'documentation'
  >,
  resolved: readonly string[] = [],
): string | undefined {
  if (
    (!record.boundary && !record.documentation) ||
    !isRelativeRequest(record.specifier)
  )
    return undefined;
  const lexical = path.resolve(
    cwd,
    path.dirname(record.importer),
    resourcePath(record.specifier),
  );
  const crosses = (boundary: SourceArea['boundary']) =>
    boundary &&
    ((record.boundary && boundary !== record.boundary) ||
      (record.documentation && boundary !== 'documentation'));
  if (crosses(lexicalBoundary(lexical, cwd)))
    return posix(path.relative(cwd, lexical));
  for (const file of [lexical, ...resolved])
    if (crosses(portableBoundary(file, cwd, areas)))
      return posix(path.relative(cwd, canonical(path.resolve(cwd, file))));
  return undefined;
}

/**
 * Enumerate dependencies and resolve local targets without loading site config
 * or executing source. CommonJS uses Node lookup; extensionless ESM uses the
 * audited Rspress/Rsbuild extension/index order and JS/JSX TypeScript fallback.
 * The early OSS entry assumes the audited default TS setup, not arbitrary
 * host resolver overrides. This is not a general alias or package resolver.
 */
export function documentationDependencies(
  cwd: string,
  file: string,
  content: string,
) {
  return parseImports(file, content).map((record) => {
    const request = resourcePath(record.specifier);
    let resolved: string | undefined;
    if (isRelativeRequest(request)) {
      if (record.kind === 'require') {
        try {
          resolved = createRequire(path.resolve(cwd, file)).resolve(request);
        } catch {
          // Missing generated script targets are normal before prepare. Keep
          // the lexical check; resolution must never execute inspected code.
        }
      } else {
        const target = path.resolve(cwd, path.dirname(file), request);
        // Rspress prepends .mjs, .mdx and .md to Rsbuild's script order.
        // Keep this bounded lookup covered by the real-resolver audit fixture.
        const extensions = [
          '.mjs',
          '.mdx',
          '.md',
          '.ts',
          '.tsx',
          '.js',
          '.jsx',
          '.json',
        ];
        const extension = path.extname(target);
        const fallback =
          extension === '.js'
            ? ['.ts', '.tsx']
            : extension === '.jsx'
              ? ['.tsx']
              : [];
        const candidates = [
          target,
          ...fallback.map(
            (candidate) => target.slice(0, -extension.length) + candidate,
          ),
          ...extensions.map((extension) => target + extension),
          ...extensions.map((extension) =>
            path.join(target, `index${extension}`),
          ),
        ];
        resolved = candidates.find(
          (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
        );
      }
    }
    return { record, specifier: record.specifier, resolved };
  });
}

/** Suggestions derive only from documented component roots, never symbols. */
function suggestedAlias(target: string, modifier: string): string | undefined {
  const aliasRoots = [
    ['src/components', '@lynx'],
    ['src/lynx-ui/components', '@lynx-ui'],
  ] as const;
  for (const [sourceRoot, alias] of aliasRoots) {
    if (target !== sourceRoot && !target.startsWith(`${sourceRoot}/`)) continue;
    const subpath = (
      target === sourceRoot ? '' : target.slice(sourceRoot.length + 1)
    )
      .replace(/\.(?:[cm]?[jt]s|[jt]sx)$/, '')
      .replace(/(^|\/)index$/, '');
    return `${alias}${subpath ? `/${subpath}` : ''}${modifier}`;
  }
  return undefined;
}

/**
 * Documentation-only adapter: no site config, TS config, producer lookup,
 * resolver initialization or migration baseline is needed for this policy.
 */
export function findDocumentationBoundaryImports(
  cwd: string,
  file: string,
  content: string,
) {
  const normalizedFile = posix(file);
  return documentationDependencies(cwd, normalizedFile, content)
    .flatMap(({ record, specifier, resolved }) => {
      const target = relativeBoundaryTarget(
        cwd,
        ossSourceAreas,
        {
          ...record,
          specifier,
          importer: normalizedFile,
          boundary: 'documentation',
        },
        resolved ? [resolved] : [],
      );
      if (target === undefined) return [];
      const modifierIndex = record.specifier.search(/[?#]/);
      const modifier =
        modifierIndex === -1 ? '' : record.specifier.slice(modifierIndex);
      return [
        {
          file: normalizedFile,
          line: record.line,
          specifier: record.specifier,
          target,
          suggestion: suggestedAlias(target, modifier),
        },
      ];
    })
    .sort((left, right) => left.line - right.line);
}
