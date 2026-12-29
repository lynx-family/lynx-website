/**
 * Check that CSS property references publish parseable formal syntax.
 *
 * Downstream tooling extracts the "Formal syntax" code block from each CSS
 * property document and parses it with css-tree's value definition syntax
 * parser, so every block must be a list of `name = grammar` definitions.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { definitionSyntax } from 'css-tree';

import { parseDocumentation } from './documentation-parser.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const scriptPath = fileURLToPath(import.meta.url);

export const propertyDocumentPattern =
  /^docs\/(en|zh)\/api\/css\/properties\/([^/]+)\.mdx?$/;

/**
 * Pages under the property directory that do not document a single property
 * and therefore have no property grammar.
 */
export const formalSyntaxExemptions = new Map([
  [
    'css-variable',
    'Documents custom properties and var(), not a single property grammar.',
  ],
]);

const formalSyntaxHeading = /^(formal syntax|形式语法)$/i;
// A definition starts at column 0 with a property name or a <type> name.
const definitionStart = /^(\S[^=]*?)\s*=(?:\s|$)/;
const typeName = /^<[^<>\s]+>$/;

function headingText(node) {
  return (node.children ?? [])
    .map((child) => child.value ?? headingText(child))
    .join('')
    .trim();
}

/**
 * Return the first code block in the document's "Formal syntax" section.
 *
 * @param {string} file Document path; its extension selects the parser.
 * @param {string} content Document source.
 * @returns {{heading: number, code?: {value: string, line: number}} | null}
 *   The section heading line and its code block, or null without a section.
 */
export function extractFormalSyntax(file, content) {
  const tree = parseDocumentation(file, content);
  const nodes = tree.children;
  const start = nodes.findIndex(
    (node) =>
      node.type === 'heading' &&
      node.depth === 2 &&
      formalSyntaxHeading.test(headingText(node)),
  );
  if (start === -1) {
    return null;
  }
  const heading = nodes[start].position.start.line;
  for (const node of nodes.slice(start + 1)) {
    if (node.type === 'heading' && node.depth <= 2) {
      break;
    }
    if (node.type === 'code') {
      return {
        heading,
        code: { value: node.value, line: node.position.start.line + 1 },
      };
    }
  }
  return { heading };
}

/**
 * Split a formal syntax block into `name = grammar` definitions.
 *
 * @param {string} source Code block contents.
 * @returns {Array<{name: string | null, body: string, line: number}>}
 *   Definitions with zero-based line offsets; name is null for text that
 *   precedes the first definition.
 */
export function splitDefinitions(source) {
  const definitions = [];
  source.split('\n').forEach((text, line) => {
    const match = definitionStart.exec(text);
    if (match) {
      definitions.push({
        name: match[1],
        body: text.slice(match[0].length),
        line,
      });
    } else if (definitions.length > 0) {
      definitions.at(-1).body += `\n${text}`;
    } else if (text.trim()) {
      definitions.push({ name: null, body: text, line });
    }
  });
  return definitions;
}

/**
 * Validate one property document's formal syntax.
 *
 * @param {string} file Repository-relative document path.
 * @param {string} content Document source.
 * @returns {Array<{file: string, line: number, reason: string}>} Violations.
 */
export function checkDocument(file, content) {
  const [, , property] = propertyDocumentPattern.exec(file);
  const violation = (line, reason) => ({ file, line, reason });
  if (formalSyntaxExemptions.has(property)) {
    return [];
  }
  const section = extractFormalSyntax(file, content);
  if (!section) {
    return [violation(1, 'missing "Formal syntax" section')];
  }
  if (!section.code) {
    return [
      violation(section.heading, '"Formal syntax" section has no code block'),
    ];
  }
  const { value, line } = section.code;
  const definitions = splitDefinitions(value);
  if (definitions[0]?.name !== property) {
    return [
      violation(
        line + (definitions[0]?.line ?? 0),
        `first definition must be "${property} = ...", found ${
          definitions[0]?.name ? `"${definitions[0].name} = ..."` : 'none'
        }`,
      ),
    ];
  }
  const violations = [];
  // css-tree reads a bare `where` as a keyword, so reject the spec prose form.
  value.split('\n').forEach((text, offset) => {
    if (/^\s*where\b/.test(text)) {
      violations.push(
        violation(
          line + offset,
          'spec-style "where" clause; list each <type> definition on its own',
        ),
      );
    }
  });
  for (const definition of definitions) {
    const at = line + definition.line;
    if (definition.name !== property && !typeName.test(definition.name)) {
      violations.push(
        violation(at, `definition name "${definition.name}" is not a <type>`),
      );
      continue;
    }
    try {
      definitionSyntax.parse(definition.body.trim());
    } catch (error) {
      violations.push(
        violation(
          at,
          `${definition.name}: ${error.message.split('\n')[0]} (css-tree)`,
        ),
      );
    }
  }
  return violations;
}

/**
 * Require each English/Chinese property pair to publish the same grammar.
 *
 * @param {Map<string, string>} sources Document sources by repository path.
 * @returns {Array<{file: string, line: number, reason: string}>} Violations.
 */
export function checkLocaleParity(sources) {
  const violations = [];
  for (const [file, content] of sources) {
    const [, locale, property] = propertyDocumentPattern.exec(file);
    if (locale !== 'en' || formalSyntaxExemptions.has(property)) {
      continue;
    }
    const zhFile = [...sources.keys()].find(
      (other) =>
        propertyDocumentPattern.exec(other)?.slice(1).join('/') ===
        `zh/${property}`,
    );
    if (!zhFile) {
      continue;
    }
    const en = extractFormalSyntax(file, content)?.code;
    const zh = extractFormalSyntax(zhFile, sources.get(zhFile))?.code;
    // Layout whitespace is not part of the grammar.
    const normalize = (code) => code.value.replace(/\s+/g, ' ').trim();
    if (en && zh && normalize(en) !== normalize(zh)) {
      violations.push({
        file: zhFile,
        line: zh.line,
        reason: `formal syntax differs from ${file}`,
      });
    }
  }
  return violations;
}

function run() {
  const files = execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      'docs/en/api/css/properties',
      'docs/zh/api/css/properties',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => propertyDocumentPattern.test(file));
  const sources = new Map(
    files.map((file) => [
      file,
      readFileSync(path.join(repoRoot, file), 'utf8'),
    ]),
  );
  const violations = [
    ...files.flatMap((file) => checkDocument(file, sources.get(file))),
    ...checkLocaleParity(sources),
  ];
  console.log(
    `Checked formal syntax in ${files.length} CSS property documents.`,
  );
  for (const { file, line, reason } of violations) {
    console.error(`${file}:${line}: ${reason}`);
  }
  if (violations.length > 0) {
    console.error(`${violations.length} formal syntax violation(s).`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  try {
    run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
