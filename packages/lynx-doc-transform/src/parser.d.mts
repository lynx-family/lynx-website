import type { Program } from 'estree';
import type { Root } from 'mdast';
import type { PluggableList } from 'unified';
// Register the MDX nodes returned alongside standard Markdown nodes.
import type {} from 'mdast-util-mdx';

/** An unchanged UTF-16 slice mapping prepared text to the original source. */
export interface SourceSegment {
  start: number;
  end: number;
  originalStart: number;
}

/** Original UTF-16 offsets, excluding delimiters and Markdown containers. */
export interface CodeRange {
  start: number;
  end: number;
  type: 'code' | 'inlineCode';
}

/** UTF-16 offsets in prepared text, including any enclosing container syntax. */
export interface PreparedRange {
  start: number;
  end: number;
}

export interface ParsedDocumentation {
  source: string;
  value: string;
  segments: SourceSegment[];
  tree: Root;
  containerPrefixes: PreparedRange[];
  jsxTags: PreparedRange[];
}

/** Audited Rspress syntax plugins; no authoring rules or transformations. */
export const documentationRemarkPlugins: Readonly<PluggableList>;

export function prepareDocumentation(content: string): {
  value: string;
  segments: SourceSegment[];
};

/** Parse .md or .mdx without evaluating document code. */
export function parseDocumentation(file: string, content: string): Root;

/** Parse and expose syntax boundaries without evaluating document code. */
export function parseDocumentationWithSourceMap(
  file: string,
  content: string,
): ParsedDocumentation;

/** Compile for scope analysis without evaluating document code. */
export function compileDocumentation(file: string, content: string): Program;

export function parseDocumentationCode(
  file: string,
  content: string,
): { tree: Root; ranges: CodeRange[] };
