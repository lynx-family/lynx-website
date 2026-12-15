/**
 * Check declared root positions and every file's lexical/physical unit in OSS src/theme, including assets
 * and ignored files. Inspect script/style dependencies without execution; computed
 * module requests and explicitly unsupported stylesheet dependency forms fail.
 * Sass import-only precedence and Less optional imports remain follow-ups.
 * Missing-root existence validation remains follow-up work.
 * Consumer prepared inputs and mapped units remain #1857/#1854 follow-ups.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContracts, type ActiveContracts } from './check-registry.js';
import {
  assertLiteralModuleRequests,
  canonical,
  classifySource,
  parseScript,
  parseScriptTree,
} from './corpus.js';
import {
  checkRuntimeBoundaries,
  type RuntimeImportRecord,
} from './runtime-boundaries.js';
import { createRuntime, type Runtime } from './runtime.js';
import {
  runtimeUnit,
  scriptFile,
  sourceFiles,
  styleFile,
} from './source-files.js';
import { stylesheetImports } from './stylesheets.js';

// Relocation units differ from source areas and owners: components and hooks
// are separate areas inside one intact src unit; src and theme share an OSS
// owner but must not depend on retaining their relative checkout positions.
// Use the same roots for corpus discovery and dependency evaluation.
const ossRuntimeUnits = ['src', 'theme'] as const;

/**
 * Adapt OSS files to the shared ImportRecord shape: importer, raw request,
 * source ownership, line and erased/value bindings. The policy evaluator uses
 * those records without needing to know how documentation was prepared.
 */
export function runtimeSourceCorpus(
  cwd: string,
  contracts: ActiveContracts,
  units: readonly string[] = ossRuntimeUnits,
): RuntimeImportRecord[] {
  // Validate before discovery: an empty redirected root emits no files, and
  // both it and its children must retain their declared checkout position.
  for (const unit of units)
    if (
      canonical(path.resolve(cwd, unit)) !== path.resolve(canonical(cwd), unit)
    )
      throw new Error(
        `${unit}: runtime root escapes its declared runtime unit`,
      );
  return sourceFiles(cwd, units).flatMap((file) => {
    if (
      runtimeUnit(cwd, units, file, false) !==
      runtimeUnit(cwd, units, file, true)
    )
      throw new Error(
        `${file}: runtime source escapes its declared runtime unit`,
      );
    if (!scriptFile.test(file) && !styleFile.test(file)) return [];
    const content = readFileSync(path.join(cwd, file), 'utf8');
    const area = classifySource(file, cwd, contracts.sourceAreas);
    if (!area || area.owner !== 'lynx-website' || area.boundary !== 'runtime')
      throw new Error(`${file}: runtime source has no OSS runtime source area`);
    const style = styleFile.test(file);
    if (!style) {
      // The shared parser extracts literal requests. Reject forms it cannot
      // enumerate before extraction, otherwise an omitted edge could make an
      // incomplete dependency graph appear to pass the check.
      assertLiteralModuleRequests(parseScriptTree(file, content));
    }
    // Keep directive resolution metadata in this internal stream: SCSS can
    // contain both exact CSS URLs and Sass partial module requests.
    const requests = style
      ? stylesheetImports(file, content).map((entry) => ({
          ...entry,
          kind: 'import' as const,
          bindings: [],
        }))
      : parseScript(file, content);
    return requests.map((record) => ({
      ...record,
      importer: file,
      sourceArea: area.id,
      owner: area.owner,
      role: area.role,
      boundary: area.boundary,
    }));
  });
}

export async function runRuntimeBoundariesCli(
  cwd = process.cwd(),
): Promise<number> {
  let runtime: Runtime | undefined;
  try {
    const contracts = await loadContracts({}, cwd);
    const corpus = runtimeSourceCorpus(cwd, contracts, ossRuntimeUnits);
    runtime = await createRuntime(cwd);
    const errors = await checkRuntimeBoundaries(
      cwd,
      contracts,
      corpus,
      runtime,
      ossRuntimeUnits,
    );
    if (errors.length) console.error(errors.join('\n'));
    else
      console.log(
        `Runtime boundaries passed (${corpus.length} module requests).`,
      );
    return errors.length ? 1 : 0;
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  } finally {
    await runtime?.close();
  }
}

if (
  process.argv[1] &&
  canonical(process.argv[1]) === canonical(fileURLToPath(import.meta.url))
)
  process.exitCode = await runRuntimeBoundariesCli();
