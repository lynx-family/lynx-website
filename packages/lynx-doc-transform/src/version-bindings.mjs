import MagicString from 'magic-string';

import { parseDocumentationCode } from './parser.mjs';

const keys = new Set(['LYNX_VERSION', 'PRIMJS_VERSION']);
const defaultBindings = parseDependencyVersions({
  LYNX: { from: 'LYNX_VERSION' },
  LYNX_DEV: { from: 'LYNX_VERSION', suffix: '-dev' },
  PRIMJS: { from: 'PRIMJS_VERSION' },
});
const bindingPattern =
  /\{\{version:([A-Z][A-Z0-9_]*)\}\}|\{versionJson\.([A-Z][A-Z0-9_]*)\}/g;

export function hasVersionBindings(source) {
  return source.includes('{{version:') || source.includes('{versionJson.');
}

function isJsonObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isVersion(value) {
  return (
    typeof value === 'string' && /^[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(value)
  );
}

export function parseDependencyVersions(manifest) {
  if (!isJsonObject(manifest)) {
    throw new Error('Dependency versions must be a JSON object');
  }
  return Object.freeze(
    Object.fromEntries(
      Object.entries(manifest).map(([key, entry]) => {
        if (!/^[A-Z][A-Z0-9_]*$/.test(key)) {
          throw new Error(`Invalid dependency version key: ${key}`);
        }
        if (
          isJsonObject(entry) &&
          Object.keys(entry).length === 1 &&
          isVersion(entry.value)
        ) {
          return [key, Object.freeze({ value: entry.value })];
        }
        if (
          !isJsonObject(entry) ||
          !keys.has(entry.from) ||
          Object.keys(entry).some(
            (field) => field !== 'from' && field !== 'suffix',
          ) ||
          (Object.hasOwn(entry, 'suffix') &&
            (typeof entry.suffix !== 'string' ||
              !/^-[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(entry.suffix)))
        ) {
          throw new Error(`Invalid dependency version binding: ${key}`);
        }
        return [
          key,
          Object.freeze({ from: entry.from, suffix: entry.suffix ?? '' }),
        ];
      }),
    ),
  );
}

/** A consumer can pin selected independent components without copying the manifest. */
export function applyVersionOverrides(bindings, overrides) {
  if (!isJsonObject(overrides))
    throw new Error('Version overrides must be a JSON object');
  const result = { ...bindings };
  for (const [key, value] of Object.entries(overrides)) {
    if (
      !Object.hasOwn(bindings, key) ||
      !Object.hasOwn(bindings[key], 'value') ||
      !isVersion(value)
    ) {
      throw new Error(`Invalid independent version override: ${key}`);
    }
    result[key] = Object.freeze({ value });
  }
  return Object.freeze(result);
}

/** Copy only the supported build inputs; never retain a mutable JSON object. */
export function createVersionContext(metadata, bindings = defaultBindings) {
  if (!isJsonObject(metadata)) {
    throw new Error('Version metadata must be a JSON object');
  }
  return Object.freeze({
    metadata: Object.freeze(
      Object.fromEntries([...keys].map((key) => [key, metadata[key]])),
    ),
    bindings,
  });
}

function fail(file, source, offset, message) {
  const lines = source.slice(0, offset).split(/\r\n|\r|\n/);
  throw new Error(
    `${file}:${lines.length}:${lines.at(-1).length + 1}: ${message}`,
  );
}

/**
 * Discover exact bindings only within AST-approved code content. Discontiguous
 * tokens stay separate: a binding cannot span a line or a container prefix.
 */
export function resolveVersionBindings(file, source, context) {
  if (!hasVersionBindings(source)) return [];
  const { ranges } = parseDocumentationCode(file, source);
  const edits = [];
  for (const range of ranges) {
    for (const match of source
      .slice(range.start, range.end)
      .matchAll(bindingPattern)) {
      const start = range.start + match.index;
      const key = match[1] ?? match[2];
      const binding = match[1]
        ? context?.bindings[key]
        : keys.has(key)
          ? { from: key, suffix: '' }
          : undefined;
      if (!binding)
        fail(file, source, start, `Unknown version binding: ${key}`);
      const value = binding.value ?? context?.metadata[binding.from];
      // Version strings are inserted verbatim into Markdown code. Reject
      // delimiters and whitespace that could change the document's syntax.
      if (!isVersion(value)) {
        fail(file, source, start, `Missing or invalid version value: ${key}`);
      }
      edits.push({
        start,
        end: start + match[0].length,
        expected: match[0],
        value: value + (binding.suffix ?? ''),
      });
    }
  }
  return edits;
}

/** Edit original source only, with explicit range and preimage validation. */
export function applyVersionEdits(file, source, edits) {
  if (!edits.length) return { code: source };
  const output = new MagicString(source);
  let previousEnd = 0;
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    if (
      !Number.isInteger(edit.start) ||
      !Number.isInteger(edit.end) ||
      edit.start < previousEnd ||
      edit.end <= edit.start ||
      edit.end > source.length ||
      source.slice(edit.start, edit.end) !== edit.expected
    ) {
      throw new Error(
        `${file}: Invalid or overlapping version edit at ${edit.start}`,
      );
    }
    output.overwrite(edit.start, edit.end, edit.value);
    previousEnd = edit.end;
  }
  return {
    code: output.toString(),
    map: output.generateMap({
      source: file,
      includeContent: true,
      hires: true,
    }),
  };
}

export function transformVersionBindings(file, source, context) {
  return applyVersionEdits(
    file,
    source,
    resolveVersionBindings(file, source, context),
  );
}
