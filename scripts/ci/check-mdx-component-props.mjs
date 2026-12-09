import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

import {
  mapPreparedPointToOriginal,
  pointAt,
} from '../documentation-source-map.mjs';
import { isAuditedDocumentationFile } from './documentation-files.mjs';
import { parseDocumentationWithSourceMap } from './documentation-parser.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const scriptPath = fileURLToPath(import.meta.url);

const MDX_CHECK_SUFFIX = '.mdxcheck.tsx';
const MDX_OR_MD = /\.mdx?$/;
// Rspress renders non-TSX markdown imports as opaque modules; type-checking
// their bodies is out of scope and would need a dedicated MDX→TSX emitter.
const SYNTHETIC_MDX_MODULE =
  'declare const _default: any;\nexport default _default;\n';

/** Match MDX's identifier rule, including `_Foo`, `$Foo`, and member names. */
export function isCustomComponent(name) {
  return (
    typeof name === 'string' &&
    (name.includes('.') ||
      (ts.isIdentifierText(name, ts.ScriptTarget.ESNext) &&
        !/^[a-z]/.test(name)))
  );
}

/** Custom props and JSX spreads both need the TypeScript program. */
function containsCheckedJsx(node) {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'JSXSpreadAttribute') return true;
  if (
    node.type === 'JSXOpeningElement' &&
    (node.name.type === 'JSXMemberExpression' ||
      isCustomComponent(node.name.name))
  )
    return true;
  return Object.values(node).some((value) =>
    Array.isArray(value)
      ? value.some(containsCheckedJsx)
      : containsCheckedJsx(value),
  );
}

/** Every emitted character maps to a copied slice or a synthetic-syntax anchor. */
function mappedWriter(prepared) {
  const quoted = new Map();
  function collectQuoted(node) {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'JSXAttribute' &&
      node.value?.type === 'Literal' &&
      typeof node.value.value === 'string'
    ) {
      quoted.set(node.value.start, node.value);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(collectQuoted);
      else collectQuoted(value);
    }
  }
  collectQuoted(prepared.tree);
  const replacements = [...quoted.values()].sort((a, b) => a.start - b.start);
  let content = '';
  const segments = [];
  function append(text, preparedStart, copied = false) {
    if (!text) return;
    segments.push({
      start: content.length,
      end: content.length + text.length,
      preparedStart,
      copied,
    });
    content += text;
  }
  function copyRaw(start, end) {
    let cursor = start;
    for (const prefix of prepared.containerPrefixes) {
      if (prefix.end <= cursor) continue;
      if (prefix.start >= end) break;
      append(prepared.value.slice(cursor, prefix.start), cursor, true);
      cursor = Math.min(end, prefix.end);
    }
    append(prepared.value.slice(cursor, end), cursor, true);
  }
  function copy(start, end) {
    let cursor = start;
    for (const value of replacements) {
      if (value.start >= end) break;
      if (value.start < cursor || value.end > end) continue;
      copyRaw(cursor, value.start);
      // Embedded JSX also needs the parser's decoded quoted value. Keep the
      // surrounding JavaScript scope and map replacement syntax to its quote.
      append(`{${JSON.stringify(value.value)}}`, value.start);
      cursor = value.end;
    }
    copyRaw(cursor, end);
  }
  return {
    append,
    copy,
    get offset() {
      return content.length;
    },
    finish: () => ({ content, segments }),
  };
}

const isElement = (node) =>
  node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';
const isExpression = (node) =>
  node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression';
const isEventProp = (name) => /^on[A-Z]/.test(name);
const eventPropMessage = (name) =>
  `event callback prop '${name}' is not allowed in MDX; move interactive logic to a TSX component`;

/**
 * Project executable MDX into a module and a document-body function. Preserve
 * complete JavaScript scopes and JSX children, but use fragments for Markdown
 * structure instead of reproducing its rendered HTML.
 */
export function buildVirtualSource(prepared) {
  const writer = mappedWriter(prepared);
  const failures = [];
  const intrinsicSpreads = new Set();
  const deferredChecks = [];
  const openingTags = new Map(prepared.jsxTags.map((tag) => [tag.start, tag]));
  const closingTags = new Map(prepared.jsxTags.map((tag) => [tag.end, tag]));
  const anchor = (node) => node.position?.start?.offset ?? node.start ?? 0;

  function reportFailure(node, message) {
    failures.push({
      ...pointAt(prepared.value, anchor(node)),
      code: 0,
      message,
    });
  }
  function fail(node, message) {
    reportFailure(node, message);
    writer.append('<></>', anchor(node));
  }
  function rejectEventProps(node) {
    if (!node || typeof node !== 'object') return;
    const name =
      node.type === 'mdxJsxAttribute'
        ? node.name
        : node.type === 'JSXAttribute'
          ? node.name.name
          : undefined;
    if (name && isEventProp(name)) {
      reportFailure(node, eventPropMessage(name));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(rejectEventProps);
      else rejectEventProps(value);
    }
  }
  function copyNode(node, trim = 0) {
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    if (typeof start !== 'number' || typeof end !== 'number') {
      fail(node, `could not locate source for ${node.type}`);
      return;
    }
    writer.copy(start + trim, end - trim);
  }
  function emitAttributeExpressions(node, asChild) {
    for (const attribute of node.attributes ?? []) {
      const spread = attribute.type === 'mdxJsxExpressionAttribute';
      const expression = spread ? attribute : attribute.value;
      if (spread || containsCheckedJsx(expression?.data?.estree)) {
        const { start, end } = expression.data.estree;
        writer.append(asChild ? '{void (' : 'void (', anchor(attribute));
        if (spread) {
          intrinsicSpreads.add(writer.offset);
          writer.append('{', anchor(attribute));
        }
        writer.copy(start, end);
        if (spread) writer.append('}', anchor(attribute));
        writer.append(asChild ? ')}' : ');\n', anchor(attribute));
      }
    }
  }
  function emitOpeningTag(node, open) {
    let cursor = open.start;
    for (const attribute of node.attributes ?? []) {
      if (
        attribute.type !== 'mdxJsxAttribute' ||
        typeof attribute.value !== 'string'
      )
        continue;
      const start = anchor(attribute);
      writer.copy(cursor, start + attribute.name.length);
      // MDX decodes character references and normalizes quoted whitespace.
      writer.append(`={${JSON.stringify(attribute.value)}}`, start);
      cursor = attribute.position.end.offset;
    }
    writer.copy(cursor, open.end);
  }
  function emitChild(node) {
    // Definitions do not render at their source location. Footnote content
    // still needs component checks, independently of this parent's children.
    if (node.type === 'definition') return;
    if (node.type === 'footnoteDefinition') {
      deferredChecks.push(node);
      return;
    }
    if (isElement(node) && isCustomComponent(node.name)) {
      const open = openingTags.get(anchor(node));
      if (!open) {
        fail(node, `could not locate opening tag for <${node.name}>`);
        return;
      }
      emitOpeningTag(node, open);
      if (/\/>$/.test(prepared.value.slice(open.start, open.end))) return;
      node.children?.forEach(emitChild);
      const close = closingTags.get(node.position.end.offset);
      if (!close || close === open) {
        fail(node, `could not locate closing tag for <${node.name}>`);
        return;
      }
      writer.copy(close.start, close.end);
    } else if (isExpression(node)) {
      copyNode(node);
    } else if (node.type === 'text') {
      writer.append(`{${JSON.stringify(node.value)}}`, anchor(node));
    } else if (node.type !== 'mdxjsEsm') {
      // Markdown nodes and intrinsic JSX remain element-shaped children.
      // Intrinsic attributes themselves are outside this component-props gate.
      writer.append('<>', anchor(node));
      if (isElement(node)) emitAttributeExpressions(node, true);
      node.children?.forEach(emitChild);
      if (typeof node.value === 'string') {
        writer.append(`{${JSON.stringify(node.value)}}`, anchor(node));
      }
      writer.append('</>', anchor(node));
    }
  }
  function emitCheck(node) {
    writer.append('(', anchor(node));
    if (isExpression(node)) copyNode(node, 1);
    else emitChild(node);
    writer.append(');\n', anchor(node));
  }
  function visitBody(node) {
    if (node.type === 'mdxjsEsm') return;
    if (
      (isElement(node) && isCustomComponent(node.name)) ||
      (isExpression(node) && containsCheckedJsx(node.data?.estree))
    ) {
      emitCheck(node);
      return;
    }
    if (isElement(node)) {
      emitAttributeExpressions(node, false);
    }
    node.children?.forEach(visitBody);
  }
  function emitModule(node) {
    if (node.type === 'mdxjsEsm') {
      copyNode(node);
      // Explicit boundaries prevent semicolonless exports absorbing checks.
      writer.append('\n;\n', anchor(node));
      return;
    }
    node.children?.forEach(emitModule);
  }
  rejectEventProps(prepared.tree);
  emitModule(prepared.tree);
  let helperName = '__mdxComponentPropsCheck';
  while (prepared.value.includes(helperName)) helperName += '_';
  writer.append(
    `\nexport function ${helperName}(props: any) {\nvoid props;\n`,
    0,
  );
  visitBody(prepared.tree);
  for (const definition of deferredChecks) {
    definition.children?.forEach(visitBody);
  }
  writer.append('}\n', 0);
  return { ...writer.finish(), failures, intrinsicSpreads };
}

/** Inspect resolved spread keys so imported handlers cannot bypass the policy. */
function findSpreadEventDiagnostics(sourceFile, checker, intrinsicSpreads) {
  const diagnostics = [];
  function checkSpread(expression, location) {
    const names = new Set();
    let unknownKeys = false;
    function inspect(type) {
      if (type.isUnion()) {
        type.types.forEach(inspect);
      } else if (
        type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown) ||
        checker
          .getIndexInfosOfType(type)
          .some(({ keyType }) => keyType.flags & ts.TypeFlags.StringLike)
      ) {
        unknownKeys = true;
      } else {
        checker.getPropertiesOfType(type).forEach((property) => {
          if (isEventProp(property.name)) names.add(property.name);
        });
      }
    }
    inspect(checker.getTypeAtLocation(expression));
    const message = names.size
      ? [...names].map(eventPropMessage).join('; ')
      : unknownKeys
        ? 'MDX spread props must have statically known keys so event callbacks can be excluded; move dynamic or interactive props to a TSX component'
        : undefined;
    if (message) {
      diagnostics.push({
        file: sourceFile,
        start: location.getStart(sourceFile),
        code: 0,
        messageText: message,
      });
    }
  }
  function visit(node) {
    if (ts.isJsxSpreadAttribute(node)) {
      checkSpread(node.expression, node);
    } else if (
      ts.isObjectLiteralExpression(node) &&
      intrinsicSpreads.has(node.getStart(sourceFile))
    ) {
      node.properties.forEach((property) => {
        if (ts.isSpreadAssignment(property)) {
          checkSpread(property.expression, node);
        }
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return diagnostics;
}

function virtualPathFor(absoluteMdxPath) {
  const dir = path.dirname(absoluteMdxPath);
  const base = path.basename(absoluteMdxPath).replace(/\.[^.]+$/, '');
  // TypeScript normalizes root names before querying the compiler host.
  return path
    .join(dir, `.${base}${MDX_CHECK_SUFFIX}`)
    .split(path.sep)
    .join('/');
}

/**
 * Run tsc over the audited MDX corpus and return every diagnostic mapped to
 * original MDX coordinates. Each result has `{ file, line, column, code,
 * message }`; parse, preparation, and projection failures have `code: 0`.
 */
export function findMdxComponentPropDiagnostics(files) {
  const virtualFiles = new Map();
  const metaMap = new Map();
  const results = [];

  for (const rel of files) {
    const abs = path.join(repoRoot, rel);
    if (!existsSync(abs)) {
      continue;
    }
    const source = readFileSync(abs, 'utf8');
    let prepared;
    try {
      prepared = parseDocumentationWithSourceMap(rel, source);
    } catch (error) {
      const line =
        error.line ?? error.place?.start?.line ?? (error.mark?.line ?? 0) + 1;
      const column =
        error.column ??
        error.place?.start?.column ??
        (error.mark?.column ?? 0) + 1;
      results.push({
        file: rel,
        ...(error.prepared
          ? mapPreparedPointToOriginal(error.prepared, line, column)
          : { line, column }),
        code: 0,
        message: `could not analyze document: ${error.message}`,
      });
      continue;
    }
    const built = buildVirtualSource(prepared);
    for (const failure of built.failures) {
      results.push({
        file: rel,
        ...failure,
        ...mapPreparedPointToOriginal(prepared, failure.line, failure.column),
      });
    }
    // A failed projection already blocks the gate; partial TSX would only add
    // syntax errors caused by the missing source ranges.
    if (built.failures.length) continue;
    const vp = virtualPathFor(abs);
    virtualFiles.set(vp, built.content);
    metaMap.set(vp, {
      segments: built.segments,
      intrinsicSpreads: built.intrinsicSpreads,
      prepared,
      rel,
    });
  }

  if (virtualFiles.size === 0) {
    return results;
  }

  const configPath = ts.findConfigFile(
    repoRoot,
    ts.sys.fileExists,
    'tsconfig.json',
  );
  if (!configPath) {
    throw new Error('tsconfig.json not found');
  }
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  if (configFile.error) {
    throw new Error(
      ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'),
    );
  }
  const { options, fileNames, errors } = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    repoRoot,
  );
  if (errors.length) {
    throw new Error(
      errors
        .map((error) =>
          ts.flattenDiagnosticMessageText(error.messageText, '\n'),
        )
        .join('\n'),
    );
  }
  // Checking, never emitting; the runtime build picks the JSX mode.
  Object.assign(options, { noEmit: true, jsx: ts.JsxEmit.ReactJSX });

  const host = ts.createCompilerHost(options);

  const originalGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
    if (virtualFiles.has(fileName)) {
      return ts.createSourceFile(
        fileName,
        virtualFiles.get(fileName),
        languageVersion,
        true,
      );
    }
    // Do not parse markdown bodies as TSX; imported markdown pages are opaque.
    if (MDX_OR_MD.test(fileName)) {
      return ts.createSourceFile(
        fileName,
        SYNTHETIC_MDX_MODULE,
        languageVersion,
        true,
      );
    }
    return originalGetSourceFile(
      fileName,
      languageVersion,
      onError,
      shouldCreate,
    );
  };

  const originalReadFile = host.readFile.bind(host);
  host.readFile = (fileName) =>
    virtualFiles.has(fileName)
      ? virtualFiles.get(fileName)
      : originalReadFile(fileName);

  const originalFileExists = host.fileExists.bind(host);
  host.fileExists = (fileName) =>
    virtualFiles.has(fileName) || originalFileExists(fileName);

  // Let relative imports of sibling `.mdx`/`.md` pages resolve to the opaque
  // synthetic module; other specifiers defer to the default resolver.
  host.resolveModuleNames = (moduleNames, containingFile) =>
    moduleNames.map((name) => {
      const resolved = ts.resolveModuleName(
        name,
        containingFile,
        options,
        host,
      );
      if (resolved.resolvedModule) {
        return resolved.resolvedModule;
      }
      if (!name.startsWith('.')) {
        return undefined;
      }
      const extensions = MDX_OR_MD.test(name) ? [''] : ['.mdx', '.md'];
      for (const extension of extensions) {
        const candidate = path.resolve(
          path.dirname(containingFile),
          name + extension,
        );
        if (existsSync(candidate)) {
          return {
            resolvedFileName: candidate,
            extension: ts.Extension.Tsx,
            isExternalLibraryImport: false,
          };
        }
      }
      return undefined;
    });

  // Load the project's real root files (global augmentations, shared types,
  // component sources) alongside the virtual files. Without them, generic
  // component inference and ambient declarations produce false positives that
  // plain `tsc -p tsconfig.json` would not.
  const program = ts.createProgram({
    rootNames: [...fileNames, ...virtualFiles.keys()],
    options,
    host,
  });

  const diagnostics = [];
  const checker = program.getTypeChecker();
  for (const virtualPath of virtualFiles.keys()) {
    const sourceFile = program.getSourceFile(virtualPath);
    if (!sourceFile) {
      results.push({
        file: metaMap.get(virtualPath).rel,
        line: 1,
        column: 1,
        code: 0,
        message: 'could not load virtual document for component prop checks',
      });
      continue;
    }
    const spreadDiagnostics = findSpreadEventDiagnostics(
      sourceFile,
      checker,
      metaMap.get(virtualPath).intrinsicSpreads,
    );
    diagnostics.push(...spreadDiagnostics);
    // As with named event bindings, reject unsupported documents before
    // checking projected callbacks that deliberately have no event context.
    if (spreadDiagnostics.length) continue;
    diagnostics.push(
      ...program.getSyntacticDiagnostics(sourceFile),
      ...program.getSemanticDiagnostics(sourceFile),
    );
  }

  for (const diagnostic of diagnostics) {
    const fileName = diagnostic.file?.fileName;
    if (!fileName || !metaMap.has(fileName)) {
      continue;
    }
    const meta = metaMap.get(fileName);
    const virtualOffset = diagnostic.start ?? 0;
    const segment =
      meta.segments.find(
        ({ start, end }) => start <= virtualOffset && virtualOffset < end,
      ) ?? meta.segments.at(-1);
    const preparedOffset = segment
      ? segment.preparedStart +
        (segment.copied
          ? Math.min(virtualOffset - segment.start, segment.end - segment.start)
          : 0)
      : 0;
    const message = ts.flattenDiagnosticMessageText(
      diagnostic.messageText,
      '\n',
    );

    const preparedPoint = pointAt(meta.prepared.value, preparedOffset);
    const original = mapPreparedPointToOriginal(
      meta.prepared,
      preparedPoint.line,
      preparedPoint.column,
    );
    results.push({
      file: meta.rel,
      line: original.line,
      column: original.column,
      code: diagnostic.code,
      message,
    });
  }

  return results;
}

/** Select tracked docs by default, or normalize explicit CLI paths. */
function filesToCheck(args) {
  if (args.length === 0) {
    return execFileSync('git', ['ls-files', '-z', 'docs', 'sharedDocs'], {
      cwd: repoRoot,
      encoding: 'utf8',
    })
      .split('\0')
      .filter(Boolean);
  }
  return args
    .map((file) =>
      path
        .relative(
          repoRoot,
          path.isAbsolute(file) ? file : path.resolve(process.cwd(), file),
        )
        .split(path.sep)
        .join('/'),
    )
    .filter((file) => !file.startsWith('../'));
}

/** Run the audit CLI and report failures through `process.exitCode`. */
function run() {
  const args = process.argv.slice(2);
  const unknownOption = args.find((argument) => argument.startsWith('--'));
  if (unknownOption) {
    console.error(`Unknown option '${unknownOption}'.`);
    process.exitCode = 1;
    return;
  }
  const files = filesToCheck(args).filter(
    (file) =>
      isAuditedDocumentationFile(file) && existsSync(path.join(repoRoot, file)),
  );
  for (const diagnostic of findMdxComponentPropDiagnostics(files)) {
    const suffix = diagnostic.code ? ` [${diagnostic.code}]` : '';
    console.error(
      `${diagnostic.file}:${diagnostic.line}:${diagnostic.column}${suffix} ${diagnostic.message}`,
    );
    process.exitCode = 1;
  }
  if (!process.exitCode) {
    console.log(
      `Checked ${files.length} MDX documents for component prop types.`,
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  run();
}
