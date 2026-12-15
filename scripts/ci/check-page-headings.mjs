import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseFragment } from 'parse5';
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

function htmlText(node) {
  if (hidden(node) || inert.has(node.tagName)) return '';
  if (node.nodeName === '#text') return node.value;
  if (node.tagName === 'img') return attr(node, 'alt') ?? '';
  return (node.childNodes ?? []).map(htmlText).join('');
}

// Count extra headings in site chrome, but only document content can supply
// the page title for a doc or doc-wide layout.
function htmlHeadings(document) {
  const headings = [];
  function visit(node, inDoc, unavailable) {
    if (inert.has(node.tagName)) return;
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
    for (const child of node.childNodes ?? []) visit(child, inDoc, unavailable);
  }
  visit(document, false, false);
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

/** Validate only Markdown/MDX routes that use a documentation layout. */
export async function checkPageHeadings(routes, outDir) {
  if (!Array.isArray(routes) || !routes.length)
    throw new Error('Empty page route manifest');
  const documents = routes.filter(
    ({ relativePath, pageType }) =>
      /\.mdx?$/.test(relativePath) &&
      (pageType === 'doc' || pageType === 'doc-wide'),
  );
  if (!documents.length)
    throw new Error('No documentation layouts in page route manifest');
  const errors = [];
  for (const { routePath, relativePath, lang } of documents) {
    // Rspress emits /dir/ as dir/index.{html,md}; /dir as dir.{html,md}.
    const stem =
      routePath.replace(/^\//, '') + (routePath.endsWith('/') ? 'index' : '');
    for (const ext of ['html', 'md']) {
      const file = path.resolve(outDir, `${stem}.${ext}`);
      const output = path.relative(outDir, file);
      const label = `${routePath} (${lang}, ${relativePath}) ${output}`;
      try {
        if (output.startsWith(`..${path.sep}`) || path.isAbsolute(output))
          throw new Error('outside build directory');
        const source = await readFile(file, 'utf8');
        const titles =
          ext === 'html'
            ? htmlHeadings(parse(source))
            : markdownHeadings(file, source);
        if (titles.length === 0 && allowMissingH1.has(routePath)) continue;
        if (titles.length !== 1 || !titles[0].valid) {
          const found = titles
            .map(
              ({ text, id }) =>
                `${JSON.stringify(text)}${id ? ` (#${id})` : ''}`,
            )
            .join(', ');
          errors.push(
            `${label}: expected one nonempty page H1, found ${titles.length}${found ? `: ${found}` : ''}`,
          );
        }
      } catch (error) {
        errors.push(`${label}: ${error.message}`);
      }
    }
  }
  return { errors, checked: documents.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , manifest, outDir = 'doc_build'] = process.argv;
  if (!manifest)
    throw new Error(
      'Usage: check-page-headings.mjs <route-manifest> [output-directory]',
    );
  const routes = JSON.parse(await readFile(manifest, 'utf8'));
  const { errors, checked } = await checkPageHeadings(routes, outDir);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(
      `Checked HTML and Markdown headings for ${checked} document routes (${routes.length - checked} other routes excluded).`,
    );
  }
}
