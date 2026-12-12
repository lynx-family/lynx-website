import { fromMarkdown } from 'mdast-util-from-markdown';
import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useContext,
} from 'react';
import type { ReactNode } from 'react';

const StepNumber = createContext('');

function flatten(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child],
  );
}

// SSG-MD interleaves Markdown strings with JSX. Parse the group once with
// one character per JSX slot so inline components cannot split a heading.
// Only root headings count, excluding code, quotes and list items.
export function MarkdownSteps({ children }: { children: ReactNode }) {
  const parent = useContext(StepNumber);
  const items = flatten(children);
  const depths = new Map<number, number>();
  let source = '';
  for (const item of items) {
    if (typeof item === 'string') {
      source += item;
      continue;
    }
    if (isValidElement(item) && typeof item.type === 'string') {
      const heading = /^h([2-6])$/.exec(item.type);
      if (heading) depths.set(source.length, Number(heading[1]));
    }
    source += '\uFFFC';
  }
  for (const node of fromMarkdown(source).children) {
    const offset = node.position?.start.offset;
    if (node.type === 'heading' && node.depth >= 2 && offset != null) {
      depths.set(offset, node.depth);
    }
  }

  const primary = Math.min(...depths.values());
  let count = 0;
  let number = parent;
  function nextPrefix() {
    count += 1;
    number = parent ? `${parent}.${count}` : String(count);
    return `${number}. `;
  }

  // Walk in source order. A nested procedure inherits the last primary
  // number, even when a subsection or another component intervenes.
  let offset = 0;
  return items.map((item, index) => {
    const start = offset;
    if (typeof item === 'string') {
      offset += item.length;
      // Rspress serializes Markdown headings in ATX form.
      return item.replace(/^ {0,3}#{2,6}[ \t]+/gm, (marker, pos) =>
        depths.get(start + pos) === primary ? marker + nextPrefix() : marker,
      );
    }
    offset += 1;
    if (
      depths.get(start) === primary &&
      isValidElement<{ children?: ReactNode }>(item)
    ) {
      return cloneElement(item, {}, nextPrefix(), item.props.children);
    }
    return (
      <StepNumber.Provider key={index} value={number}>
        {item}
      </StepNumber.Provider>
    );
  });
}
