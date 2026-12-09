// TODO: Match the parser's CR/LF/CRLF line counting in offsetAt and pointAt;
// standalone CR currently maps diagnostics to the wrong line.
function offsetAt(text, line, column) {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const newline = text.indexOf('\n', offset);
    if (newline < 0) return text.length;
    offset = newline + 1;
  }
  return Math.min(offset + column - 1, text.length);
}

export function pointAt(text, offset) {
  const lines = text.slice(0, offset).split('\n');
  return { line: lines.length, column: lines.at(-1).length + 1 };
}

/** Map diagnostics through the shared parser's unchanged UTF-16 slices. */
export function mapPreparedPointToOriginal(
  { source, value, segments },
  line,
  column,
) {
  const offset = offsetAt(value, line, column);
  const segment =
    segments.find(({ start, end }) => start <= offset && offset < end) ??
    // Inserted heading escapes point to the next original character;
    // end-of-input diagnostics point to the end of the last slice.
    segments.find(({ start }) => start >= offset) ??
    segments.at(-1);
  const original = segment
    ? segment.originalStart +
      Math.max(0, Math.min(offset - segment.start, segment.end - segment.start))
    : source.length;
  return pointAt(source, original);
}
