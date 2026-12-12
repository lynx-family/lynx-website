import {
  parseDocumentationCode,
  prepareDocumentation,
} from '@lynx-js/lynx-doc-transform/parser';

import {
  mapPreparedPointToOriginal,
  pointAt,
} from '../documentation-source-map.mjs';

function* leadingStyles(tree) {
  for (const block of tree.children) {
    // MDX can wrap a single-line JSX pair in a Markdown paragraph.
    const nodes = block.type === 'paragraph' ? block.children : [block];
    for (const node of nodes) {
      // Skip prelude nodes that do not start the document body.
      if (
        node.type === 'mdxjsEsm' ||
        node.type === 'definition' ||
        node.type === 'footnoteDefinition' ||
        (node.type === 'text' && !node.value.trim()) ||
        ((node.type === 'mdxFlowExpression' ||
          node.type === 'mdxTextExpression') &&
          node.data.estree.body.length === 0)
      ) {
        continue;
      }
      // Report each leading style block until the first body node.
      if (
        (node.type === 'mdxJsxFlowElement' ||
          node.type === 'mdxJsxTextElement') &&
        node.name === 'style'
      ) {
        yield node.position.start;
        continue;
      }
      return;
    }
  }
}

/** Adapt Rspress input to ESLint without offering edits to prepared text. */
export function createMdxProcessor() {
  const inputs = new Map();
  return {
    meta: { name: 'lynx/rspress-mdx', version: '1.0.0' },
    supportsAutofix: false,
    preprocess(source, filename) {
      // Discard stale state even if preparing the next input fails.
      inputs.delete(filename);
      try {
        const prepared = prepareDocumentation(source);
        inputs.set(filename, { source, ...prepared });
        return [prepared.value];
      } catch (error) {
        // gray-matter preserves the leading newline after the opening fence,
        // so YAML's zero-based mark already includes that source line.
        error.lineNumber = error.line ?? (error.mark?.line ?? 0) + 1;
        error.column = (error.mark?.column ?? 0) + 1;
        throw error;
      }
    },
    postprocess([messages], filename) {
      const { source, value, segments } = inputs.get(filename);
      inputs.delete(filename);
      const originalPoint = (line, column) =>
        mapPreparedPointToOriginal({ source, value, segments }, line, column);
      const mappedMessages = messages.map((message) => {
        // Fixes and suggestions refer to prepared offsets. This adapter is
        // intentionally diagnostic-only, including when ESLint uses --fix.
        const { fix, suggestions, ...mapped } = message;
        if (message.line && message.column) {
          Object.assign(mapped, originalPoint(message.line, message.column));
        }
        if (message.endLine && message.endColumn) {
          const end = originalPoint(message.endLine, message.endColumn);
          Object.assign(mapped, { endLine: end.line, endColumn: end.column });
        }
        return mapped;
      });
      // Authoring policy belongs to the site; the shared compiler retains
      // legacy support for consuming sites that have not migrated yet.
      const hasLegacyBinding = source.includes('{versionJson.');
      if (
        messages.some(({ fatal }) => fatal) ||
        (!hasLegacyBinding && !source.includes('<style'))
      ) {
        return mappedMessages;
      }

      const { tree, ranges } = parseDocumentationCode(filename, source);
      for (const { line, column } of leadingStyles(tree)) {
        mappedMessages.push({
          ruleId: 'lynx/no-leading-style',
          severity: 2,
          message:
            'Remove the leading <style> block. Use shared MDX components or move styles into a component stylesheet.',
          ...originalPoint(line, column),
        });
      }
      if (hasLegacyBinding) {
        for (const { start, end } of ranges) {
          for (const match of source
            .slice(start, end)
            .matchAll(/\{versionJson\.([A-Z][A-Z0-9_]*)\}/g)) {
            mappedMessages.push({
              ruleId: 'lynx/no-legacy-version-binding',
              severity: 2,
              message:
                'Use {{version:LYNX}}, {{version:LYNX_DEV}}, or {{version:PRIMJS}} instead of legacy versionJson code bindings.',
              ...pointAt(source, start + match.index),
            });
          }
        }
      }
      return mappedMessages;
    },
  };
}
