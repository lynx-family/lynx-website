import { parseFragment } from 'parse5';
import { parseDocumentation } from './documentation-parser.mjs';

const inert = new Set([
  'template',
  'script',
  'style',
  'noscript',
  'iframe',
  'svg',
  'math',
]);
const allowMissingH1 = new Set([
  // These hosts embed the titled Living Spec document.
  '/guide/spec',
  '/zh/guide/spec',
  // Existing empty placeholders; remove each exception when the page gains
  // content or is retired.
  '/guide/interaction/storage',
  '/zh/guide/interaction/storage',
  '/ui/faqs',
  '/zh/ui/faqs',
  '/ui/troubleshooting',
  '/zh/ui/troubleshooting',
]);
const attr = (node, name) => node.attrs?.find((a) => a.name === name)?.value;
const hidden = (node) =>
  attr(node, 'hidden') !== undefined ||
  attr(node, 'aria-hidden') === 'true' ||
  attr(node, 'inert') !== undefined;

function htmlText(root) {
  const stack = [root];
  let text = '';
  while (stack.length) {
    const node = stack.pop();
    if (hidden(node) || inert.has(node.tagName)) continue;
    if (node.nodeName === '#text') text += node.value;
    else if (node.tagName === 'img') text += attr(node, 'alt') ?? '';
    else if (node.childNodes) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        stack.push(node.childNodes[i]);
      }
    }
  }
  return text;
}

// Count extra headings in site chrome, but only document content can supply
// the page title for a doc or doc-wide layout.
function htmlHeadings(document) {
  const headings = [];
  const stack = [{ node: document, inDoc: false, unavailable: false }];
  while (stack.length) {
    let { node, inDoc, unavailable } = stack.pop();
    if (inert.has(node.tagName)) continue;
    inDoc ||= (attr(node, 'class') ?? '').split(/\s+/).includes('rspress-doc');
    unavailable ||=
      hidden(node) || ['nav', 'aside', 'footer'].includes(node.tagName);
    if (node.tagName === 'h1') {
      headings.push({
        text: htmlText(node).trim(),
        id: attr(node, 'id'),
        inDoc,
        unavailable,
      });
    }
    const children = node.childNodes ?? [];
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ node: children[i], inDoc, unavailable });
    }
  }
  return headings.map(({ text, id, inDoc, unavailable }) => ({
    text,
    id,
    valid: Boolean(text) && !unavailable && inDoc,
  }));
}

function markdownText(node) {
  if (node.type === 'html') return ''; // Inline formatting tags aren't title text.
  return (
    node.value ?? node.alt ?? (node.children ?? []).map(markdownText).join('')
  );
}

function markdownHeadings(file, source) {
  const headings = [];
  function visit(node, topLevel) {
    if (node.type === 'heading' && node.depth === 1) {
      const text = markdownText(node).trim();
      headings.push({ text, valid: topLevel && Boolean(text) });
    } else if (node.type === 'html' && /<h1[\s/>]/i.test(node.value)) {
      // An HTML heading in the export is still an extra heading, but cannot
      // replace the Markdown title consumed by clients that strip raw HTML.
      for (const heading of htmlHeadings(parseFragment(node.value))) {
        headings.push({ ...heading, valid: false });
      }
    }
    for (const child of node.children ?? []) visit(child, node.type === 'root');
  }
  visit(parseDocumentation(file, source), false);
  return headings;
}

export function isDocumentationPage({ relativePath, pageType }) {
  return (
    /\.mdx?$/.test(relativePath) &&
    (pageType === 'doc' || pageType === 'doc-wide')
  );
}

export function checkPageHeading(routePath, file, content) {
  const titles =
    typeof content === 'string'
      ? markdownHeadings(file, content)
      : htmlHeadings(content);
  if (titles.length === 0 && allowMissingH1.has(routePath)) return;
  if (titles.length === 1 && titles[0].valid) return;
  const found = titles
    .map(({ text, id }) => `${JSON.stringify(text)}${id ? ` (#${id})` : ''}`)
    .join(', ');
  return `expected one nonempty page H1, found ${titles.length}${found ? `: ${found}` : ''}`;
}
