import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checkDocument,
  checkLocaleParity,
  splitDefinitions,
} from './check-css-formal-syntax.mjs';

const file = 'docs/en/api/css/properties/margin.mdx';

function doc(section) {
  return `---\ntitle: margin\n---\n\n## Syntax\n\n\`\`\`css\nmargin: 1px;\n\`\`\`\n\n${section}\n\n## Compatibility\n`;
}

function reasons(content, path = file) {
  return checkDocument(path, content).map(({ reason }) => reason);
}

test('accepts property and <type> definitions', () => {
  assert.deepEqual(
    reasons(
      doc(
        '## Formal syntax\n\n```\nmargin =\n  [ <length-percentage> | auto ]{1,4}\n\n<length-percentage> =\n  <length>      |\n  <percentage>\n```',
      ),
    ),
    [],
  );
});

test('accepts the Chinese heading', () => {
  assert.deepEqual(
    reasons(
      doc('## 形式语法\n\n```\nmargin = auto\n```'),
      'docs/zh/api/css/properties/margin.mdx',
    ),
    [],
  );
});

test('reports a trailing combinator', () => {
  const [reason] = reasons(
    doc('## Formal syntax\n\n```\nmargin =\n  <length>  |\n  auto      |\n```'),
  );
  assert.match(reason, /^margin: Unexpected combinator/);
});

test('reports declarations written as examples', () => {
  assert.deepEqual(
    reasons(doc('## Formal syntax\n\n```css\n/* default */\nmargin: 0;\n```')),
    ['first definition must be "margin = ...", found none'],
  );
});

test('reports spec-style where clauses', () => {
  assert.deepEqual(
    reasons(
      doc('## Formal syntax\n\n```\nmargin = <x>\nwhere\n<x> = auto\n```'),
    ),
    ['spec-style "where" clause; list each <type> definition on its own'],
  );
});

test('reports a block that omits the property name', () => {
  assert.deepEqual(reasons(doc('## Formal syntax\n\n```\n<x> = auto\n```')), [
    'first definition must be "margin = ...", found "<x> = ..."',
  ]);
});

test('reports missing sections and code blocks', () => {
  assert.deepEqual(reasons(doc('')), ['missing "Formal syntax" section']);
  assert.deepEqual(reasons(doc('## Formal syntax\n\nmargin = auto')), [
    '"Formal syntax" section has no code block',
  ]);
});

test('exempts documents without a single property grammar', () => {
  assert.deepEqual(
    reasons(doc(''), 'docs/en/api/css/properties/css-variable.mdx'),
    [],
  );
});

test('splits definitions at unindented names', () => {
  assert.deepEqual(
    splitDefinitions('a =\n  b |\n  c\n\n<b> = x').map(({ name, line }) => ({
      name,
      line,
    })),
    [
      { name: 'a', line: 0 },
      { name: '<b>', line: 4 },
    ],
  );
});

test('requires both locales to publish the same grammar', () => {
  const zh = 'docs/zh/api/css/properties/margin.mdx';
  const same = doc('## Formal syntax\n\n```\nmargin = auto\n```');
  assert.deepEqual(
    checkLocaleParity(
      new Map([
        [file, same],
        [zh, doc('## 形式语法\n\n```\nmargin = auto\n```')],
      ]),
    ),
    [],
  );
  assert.deepEqual(
    checkLocaleParity(
      new Map([
        [file, same],
        [zh, doc('## 形式语法\n\n```\nmargin = <length>\n```')],
      ]),
    ).map(({ file: path, reason }) => [path, reason]),
    [[zh, `formal syntax differs from ${file}`]],
  );
});
