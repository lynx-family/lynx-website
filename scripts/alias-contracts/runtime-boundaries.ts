/**
 * Check supplied direct dependencies for declared intact runtime units: targets
 * resolve, relative requests stay within lexical/physical unit boundaries,
 * and imports into another unit require a permitted shared entry.
 * Runtime does not depend on documentation except declared host metadata.
 * This does not prove program behavior or full Sass/Less compiler resolution.
 * Sass import-only precedence and Less optional-import semantics are not modeled.
 * Literal require requests use ESM probes; CommonJS export-condition parity is
 * not covered. Local executable Markdown/MDX targets require TypeScript agreement.
 * Gates 2/3 retain alias/export policy; relocated consumer units are out of scope.
 */
import { existsSync, statSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import type { ActiveContracts } from './check-registry.js';
import { readTsConfig } from './check-resolution.js';
import {
  canonical,
  classifySource,
  isRelativeRequest,
  lexicalBoundary,
  matchingAlias,
  portableBoundary,
  resolvedResource,
  resourcePath,
  type ImportRecord,
} from './corpus.js';
import type { Runtime } from './runtime.js';
import { runtimeUnit, scriptFile, styleFile } from './source-files.js';
import { stylesheetDependency, type StyleResolution } from './stylesheets.js';

/** Stylesheet semantics are internal metadata, not a shared corpus schema change. */
export type RuntimeImportRecord = ImportRecord & {
  styleResolution?: StyleResolution;
};

const declaration = (file: string) => /\.d\.[cm]?ts$/.test(file);
const declaredImplementation = (file: string) =>
  canonical(file.replace(/\.d\.([cm]?)ts$/, '.$1js'));

export async function checkRuntimeBoundaries(
  cwd: string,
  contracts: ActiveContracts,
  corpus: readonly RuntimeImportRecord[],
  runtime: Runtime,
  units: readonly string[],
): Promise<string[]> {
  const errors = new Set<string>();
  const options = readTsConfig(cwd).options;
  const host = ts.createCompilerHost(options);
  // Lexical membership preserves the written directory boundary. Physical
  // membership follows symlinks (including existing parents of missing leaves).
  // Check both: a path that looks local can physically point outside its unit.
  const unitOf = (file: string, physical: boolean) =>
    runtimeUnit(cwd, units, file, physical);
  for (const record of corpus) {
    const unit = unitOf(record.importer, false);
    if (!unit) continue;
    const report = (message: string) =>
      errors.add(
        `${record.importer}:${record.line} ${record.specifier}: ${message}`,
      );
    // Policy uses the path without ?/# modifiers; resolvers receive the
    // original specifier so requests such as "./icon.svg?raw" keep their mode.
    const request = resourcePath(record.specifier);
    const stylesheet = styleFile.test(record.importer);
    const alias = matchingAlias(request, contracts.aliases);
    // Requiring at least one binding keeps side-effect imports executable:
    // `[].every(...)` alone would incorrectly erase `import "./style.css"`.
    const erased =
      declaration(record.importer) ||
      (record.bindings.length > 0 &&
        record.bindings.every((binding) => binding.typeOnly));
    const importerArea = classifySource(
      record.importer,
      cwd,
      contracts.sourceAreas,
    );
    if (
      unitOf(record.importer, true) !== unit ||
      importerArea?.owner !== record.owner
    )
      report('importer escapes its declared runtime unit or owner');
    if (!stylesheet && isBuiltin(request)) continue;
    let style: ReturnType<typeof stylesheetDependency> | undefined;
    try {
      if (stylesheet)
        style = stylesheetDependency(
          cwd,
          record.importer,
          record.specifier,
          contracts.aliases,
          record.styleResolution,
        );
    } catch (error) {
      report((error as Error).message);
      continue;
    }
    if (style?.external) continue;
    const relative = style?.relative ?? isRelativeRequest(request);
    if (request.includes('!') || path.isAbsolute(request)) {
      report(
        'absolute paths and inline loader requests have no portable unit contract',
      );
      continue;
    }
    if (relative) {
      // Check the written path before consulting resolver aliases. A redirect
      // to a valid local file must not legalize "../../theme/private" in src.
      const lexical = path.resolve(
        cwd,
        path.dirname(record.importer),
        resourcePath(style?.specifier ?? request),
      );
      if (unitOf(lexical, false) !== unit || unitOf(lexical, true) !== unit)
        report(
          'relative dependency leaves its intact runtime unit; use a permitted shared entry',
        );
    }
    // Apply the same target rules to TypeScript and each runtime resolver.
    const checkTarget = (target: string, environment: string) => {
      if (!existsSync(target) || !statSync(target).isFile()) {
        report(`[${environment}] target is not an existing file`);
        return;
      }
      const area = classifySource(target, cwd, contracts.sourceAreas);
      // Only the exact declared host metadata entry can expose a public data
      // file. Its actual target policy is still checked by Gates 2/3.
      const hostMetadata =
        alias?.id === 'version-data' &&
        request === alias.specifier &&
        area?.id === 'oss-version-data' &&
        canonical(target) === canonical(path.join(cwd, area.root));
      const inDocs =
        /^(docs|sharedDocs)(?:\/|$)/.test(
          path.relative(cwd, target).split(path.sep).join('/'),
        ) ||
        /^(docs|sharedDocs)(?:\/|$)/.test(
          path.relative(cwd, canonical(target)).split(path.sep).join('/'),
        ) ||
        lexicalBoundary(target, cwd) === 'documentation' ||
        portableBoundary(target, cwd, contracts.sourceAreas) ===
          'documentation';
      if (inDocs && !hostMetadata)
        report(
          `[${environment}] runtime must not depend on documentation or public asset source`,
        );
      const lexicalUnit = unitOf(target, false);
      const physicalUnit = unitOf(target, true);
      if (
        relative &&
        (lexicalUnit !== unit ||
          physicalUnit !== unit ||
          !area ||
          area.owner !== record.owner)
      )
        report(
          `[${environment}] relative target escapes its runtime unit or owner`,
        );
      // A package import can name a local file. Gates 2/3 govern registered
      // aliases; Rspress itself supplies the public active-theme entry.
      else if (
        !relative &&
        !alias &&
        request !== '@rspress/core/theme' &&
        ((lexicalUnit !== undefined && lexicalUnit !== unit) ||
          (physicalUnit !== undefined && physicalUnit !== unit))
      )
        report(
          `[${environment}] cross-unit dependency requires a permitted shared entry`,
        );
    };
    let typeTarget: string | undefined;
    if (!stylesheet) {
      const importer = path.resolve(cwd, record.importer);
      typeTarget = ts.resolveModuleName(
        record.specifier,
        importer,
        options,
        host,
        undefined,
        undefined,
        ts.getImpliedNodeFormatForFile(importer, undefined, host, options),
      ).resolvedModule?.resolvedFileName;
      if (typeTarget) checkTarget(typeTarget, 'typescript');
      if (erased) {
        // `import type` has no emitted runtime request, but its real type file
        // still needs to exist and obey the dependency boundary.
        if (!typeTarget)
          report('[typescript] type-only target does not resolve to a file');
        continue;
      }
    }
    for (const environment of runtime.environments) {
      // Rspress supplies effective web/node/node_md module resolvers through
      // createRuntime. Local stylesheet directives use the bounded partial-file
      // lookup instead; the normal JS resolver does not implement Sass lookup.
      const resolved =
        stylesheet && relative
          ? style?.target
          : await environment.resolve(record.importer, record.specifier);
      const target = resolved && resolvedResource(record.specifier, resolved);
      if (!target) {
        report(`[${environment.name}] target does not resolve`);
        continue;
      }
      checkTarget(target, environment.name);
      if (declaration(target))
        report(
          `[${environment.name}] executable import resolves only to a declaration`,
        );
      // Gate 2 checks declared aliases, including ambient framework adapters.
      // Here local scripts must agree physically, except foo.d.ts may describe
      // the neighboring foo.js implementation. An ambient "*.svg" type cannot
      // stand in for an asset: checkTarget already requires the runtime file.
      // Markdown/MDX also compile to executable modules. A runtime document
      // winner must not hide a neighboring script selected by TypeScript.
      if (
        !stylesheet &&
        relative &&
        (scriptFile.test(target) ||
          /\.mdx?$/.test(target) ||
          (typeTarget !== undefined && scriptFile.test(typeTarget)))
      ) {
        if (!typeTarget)
          report('[typescript] local script target does not resolve');
        else if (
          canonical(target) !== canonical(typeTarget) &&
          !(
            declaration(typeTarget) &&
            canonical(target) === declaredImplementation(canonical(typeTarget))
          )
        )
          report(
            `[${environment.name}] runtime and TypeScript resolve different local modules`,
          );
      }
    }
  }
  return [...errors];
}
