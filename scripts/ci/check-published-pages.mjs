import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'parse5';
import { blogRouteKind } from '../../src/lib/blog-routing.ts';
import { collectHtmlFiles } from '../build/generated-html.mts';
import { InternalAnchors } from '../build/internal-anchors.mts';
import { checkBlogShareImage } from './check-blog-share-image.mjs';
import {
  checkPageHeading,
  isDocumentationPage,
} from './check-page-headings.mjs';
import { report } from './report-page-check.mjs';

// Rspress emits /dir/ as dir/index.{html,md}; /dir as dir.{html,md}.
function outputStem(routePath) {
  return (
    routePath.replace(/^\//, '') + (routePath.endsWith('/') ? 'index' : '')
  );
}

export async function checkPublishedPages(
  { routes, siteUrl, base },
  outDir,
  { allowlist = {}, headingsOnly = false } = {},
) {
  if (!Array.isArray(routes) || !routes.length)
    throw new Error('Empty page route manifest');
  const documents = routes.filter(isDocumentationPage);
  if (!documents.length)
    throw new Error('No documentation layouts in page route manifest');

  const headings = { errors: [], checked: documents.length };
  const anchors = headingsOnly ? undefined : new InternalAnchors();
  const blogImages = { errors: [] };
  const blogPages = new Map();
  // Start with expected outputs so missing HTML and Markdown still fail H1 checks.
  const files = new Map();
  for (const { routePath, relativePath, lang } of documents) {
    const stem = outputStem(routePath);
    for (const ext of ['html', 'md']) {
      const file = path.resolve(outDir, `${stem}.${ext}`);
      files.set(file, {
        routePath,
        label: `${routePath} (${lang}, ${relativePath})`,
      });
    }
  }

  if (!headingsOnly) {
    for (const { routePath } of routes) {
      if (!blogRouteKind(routePath)) continue;
      const file = path.resolve(outDir, outputStem(routePath) + '.html');
      blogPages.set(file, routePath);
      if (!files.has(file)) files.set(file, null);
    }
  }

  let scanError;
  if (anchors) {
    try {
      const html = await collectHtmlFiles(outDir);
      if (!html.length) throw new Error('No HTML files found');
      for (const file of html) {
        const key = path.resolve(file);
        if (!files.has(key)) files.set(key, null);
      }
    } catch (error) {
      scanError = `Incomplete anchor scan at ${outDir}: ${error.message}`;
    }
  }

  for (const [file, doc] of files) {
    const output = path.relative(outDir, file).split(path.sep).join('/');
    const html = file.endsWith('.html');
    let content;
    try {
      if (output.startsWith('../') || path.isAbsolute(output))
        throw new Error('outside build directory');
      const source = await fs.readFile(file, 'utf8');
      content = html ? parse(source) : source;
    } catch (error) {
      if (doc) headings.errors.push(`${doc.label} ${output}: ${error.message}`);
      if (blogPages.has(file))
        blogImages.errors.push(`${output}: ${error.message}`);
      if (html)
        scanError ??= `Incomplete anchor scan at ${output}: ${error.message}`;
      continue;
    }
    if (blogPages.has(file)) {
      try {
        await checkBlogShareImage(content, { siteUrl, base }, outDir);
      } catch (error) {
        blogImages.errors.push(`${blogPages.get(file)}: ${error.message}`);
      }
    }
    if (html && anchors && !scanError)
      anchors.add(content, {
        siteUrl,
        base,
        pagePath: output,
      });
    if (!doc) continue;
    try {
      const error = checkPageHeading(doc.routePath, file, content);
      if (error) headings.errors.push(`${doc.label} ${output}: ${error}`);
    } catch (error) {
      headings.errors.push(`${doc.label} ${output}: ${error.message}`);
    }
  }

  if (!anchors) return { headings };
  return {
    headings,
    blogImages,
    anchors: scanError ? { errors: [scanError] } : anchors.check(allowlist),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {
    positionals: [manifest, outDir = 'doc_build'],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      results: { type: 'string' },
      'headings-only': { type: 'boolean' },
    },
  });
  if (!manifest) throw new Error('Expected a page route manifest');
  const readJson = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));
  const pages = await readJson(manifest);
  const headingsOnly = values['headings-only'];
  const allowlist = headingsOnly
    ? {}
    : await readJson(
        new URL('./internal-anchor-allowlist.json', import.meta.url),
      );
  const checks = await checkPublishedPages(
    headingsOnly && Array.isArray(pages) ? { routes: pages } : pages,
    outDir,
    { allowlist, headingsOnly },
  );
  if (values.results) await fs.mkdir(values.results, { recursive: true });
  for (const [name, result] of Object.entries(checks)) {
    if (values.results) {
      await fs.writeFile(
        path.join(values.results, name + '.json'),
        JSON.stringify(result),
      );
    } else {
      report(result);
    }
  }
}
