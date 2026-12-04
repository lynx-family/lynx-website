import { fromMarkdown } from 'mdast-util-from-markdown';
import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useContext,
} from 'react';
import type { ReactElement, ReactNode } from 'react';

const StepNumber = createContext('');

function flatten(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child],
  );
}

type Heading = {
  offset: number;
  depth: number;
  contentOffset?: number;
  child?: number;
};

/**
 * Rspress SSG-MD passes Markdown as strings interleaved with JSX. Parse their
 * combined shape so inline JSX does not split a heading, and fenced code,
 * blockquotes and lists cannot accidentally become primary steps.
 */
export function MarkdownSteps({ children }: { children: ReactNode }) {
  const parentNumber = useContext(StepNumber);
  const items = flatten(children);
  const offsets: number[] = [];
  const headings: Heading[] = [];
  let source = '';

  items.forEach((child, index) => {
    offsets.push(source.length);
    if (typeof child === 'string') {
      source += child;
    } else {
      if (isValidElement(child) && typeof child.type === 'string') {
        const match = /^h([2-6])$/.exec(child.type);
        if (match) {
          headings.push({
            offset: source.length,
            depth: Number(match[1]),
            child: index,
          });
        }
      }
      // A single inert character keeps source offsets aligned across JSX.
      source += '\uFFFC';
    }
  });

  for (const node of fromMarkdown(source).children) {
    if (node.type !== 'heading' || node.depth < 2) continue;
    const offset = node.position!.start.offset!;
    // Rspress normalizes authored headings to ATX Markdown.
    const marker = /^ {0,3}#{2,6}[ \t]+/.exec(source.slice(offset));
    if (marker) {
      headings.push({
        offset,
        contentOffset: offset + marker[0].length,
        depth: node.depth,
      });
    }
  }

  const primaryDepth = Math.min(...headings.map(({ depth }) => depth));
  const primary = headings
    .filter(({ depth }) => depth === primaryDepth)
    .sort((a, b) => a.offset - b.offset);
  let nextHeading = 0;
  let number = parentNumber;

  return items.map((child, index) => {
    const start = offsets[index];
    const end = offsets[index + 1] ?? source.length;
    const edits: { offset: number; prefix: string }[] = [];

    while (nextHeading < primary.length && primary[nextHeading].offset < end) {
      const heading = primary[nextHeading];
      nextHeading += 1;
      number = parentNumber
        ? `${parentNumber}.${nextHeading}`
        : String(nextHeading);
      const prefix = `${number}. `;
      if (heading.child === index && isValidElement(child)) {
        const element = child as ReactElement<{ children?: ReactNode }>;
        child = cloneElement(element, {}, prefix, element.props.children);
      } else {
        edits.push({ offset: heading.contentOffset! - start, prefix });
      }
    }

    if (typeof child === 'string') {
      let markdown = child;
      for (const edit of edits.reverse()) {
        markdown =
          markdown.slice(0, edit.offset) +
          edit.prefix +
          markdown.slice(edit.offset);
      }
      child = markdown;
    }

    return (
      <StepNumber.Provider key={index} value={number}>
        {child}
      </StepNumber.Provider>
    );
  });
}
