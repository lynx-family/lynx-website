import { prepareDocumentation } from '@lynx-js/lynx-doc-transform/parser';

function offsetAt(text, line, column) {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const newline = text.indexOf('\n', offset);
    if (newline < 0) return text.length;
    offset = newline + 1;
  }
  return Math.min(offset + column - 1, text.length);
}

function pointAt(text, offset) {
  const lines = text.slice(0, offset).split('\n');
  return { line: lines.length, column: lines.at(-1).length + 1 };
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
      function originalPoint(line, column) {
        const offset = offsetAt(value, line, column);
        const segment =
          segments.find(({ start, end }) => start <= offset && offset < end) ??
          // Inserted heading escapes point to the next original character;
          // end-of-input diagnostics point to the end of the last slice.
          segments.find(({ start }) => start >= offset) ??
          segments.at(-1);
        const original = segment
          ? segment.originalStart +
            Math.max(
              0,
              Math.min(offset - segment.start, segment.end - segment.start),
            )
          : source.length;
        return pointAt(source, original);
      }
      return messages.map((message) => {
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
    },
  };
}
