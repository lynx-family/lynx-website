import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

import { parseDocumentation } from './parser.mjs';
import { createVersionContext } from './version-bindings.mjs';

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanRoute(value) {
  return (
    typeof value === 'string' &&
    /^\/[A-Za-z0-9/_-]*$/.test(value) &&
    !value.includes('//') &&
    (value === '/' || !value.endsWith('/'))
  );
}

function inside(root, file) {
  const relative = path.relative(root, file);
  return (
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  // Only mdast children are needed; ESM is inspected separately below.
  for (const child of node.children ?? []) walk(child, visit);
}

/**
 * Load retained sources, without copying Current or evaluating applicability.
 * The returned pages can be passed directly to Rspress's public addPages hook.
 */
export function loadScopedSnapshot(manifestFile) {
  if (!path.isAbsolute(manifestFile))
    throw new Error('Snapshot manifest path must be absolute');
  const fail = (message) => {
    throw new Error(`${manifestFile}: ${message}`);
  };
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  if (!object(manifest)) fail('Expected a snapshot manifest object');
  for (const key of ['scope', 'snapshot']) {
    if (
      typeof manifest[key] !== 'string' ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest[key])
    )
      fail(`Invalid ${key} identity`);
  }
  if (
    !object(manifest.appliesTo) ||
    !Object.keys(manifest.appliesTo).length ||
    Object.values(manifest.appliesTo).some(
      (value) => typeof value !== 'string' || !value.trim(),
    )
  )
    fail('appliesTo must describe the historical technical context');
  const resolveInput = (key) => {
    const value = manifest[key];
    if (typeof value !== 'string' || !value || path.isAbsolute(value))
      fail(`${key} must be a path relative to the manifest`);
    return realpathSync(path.resolve(path.dirname(manifestFile), value));
  };
  const root = resolveInput('content');
  if (!statSync(root).isDirectory()) fail('content must be a directory');
  const versionFile = resolveInput('bindings');
  if (!inside(root, versionFile))
    fail('bindings must be retained inside the content directory');
  createVersionContext(JSON.parse(readFileSync(versionFile, 'utf8')));
  if (!object(manifest.entries) || !Object.keys(manifest.entries).length)
    fail('entries must map public routes to retained Markdown files');
  const sharedRoutes = manifest.sharedRoutes ?? [];
  if (!Array.isArray(sharedRoutes) || !sharedRoutes.every(cleanRoute))
    fail('sharedRoutes must contain explicit, extensionless site routes');
  const documentPath = (file) => {
    const resolved = realpathSync(file);
    if (!inside(root, resolved))
      fail(`Markdown import leaves the retained content: ${file}`);
    if (!/\.mdx?$/.test(resolved) || !statSync(resolved).isFile())
      fail(`Expected a retained Markdown file: ${file}`);
    return resolved;
  };
  const pages = Object.entries(manifest.entries).map(
    ([routePath, relative]) => {
      if (!cleanRoute(routePath)) fail(`Invalid public route: ${routePath}`);
      if (typeof relative !== 'string' || path.isAbsolute(relative))
        fail(`Entry must be relative to content: ${routePath}`);
      return Object.freeze({
        routePath,
        filepath: documentPath(path.resolve(root, relative)),
      });
    },
  );
  // Rspress indexes page metadata by source file as well as by route.
  // A retained module therefore has one public entry.
  if (new Set(pages.map(({ filepath }) => filepath)).size !== pages.length)
    fail('Each entry must have a distinct source file');
  const routes = new Set(pages.map(({ routePath }) => routePath));
  const allowedRoutes = new Set([...routes, ...sharedRoutes]);
  const documents = new Map();
  function inspect(file) {
    if (documents.has(file)) return documents.get(file);
    const result = { imports: [], links: [] };
    documents.set(file, result);
    const tree = parseDocumentation(file, readFileSync(file, 'utf8'));
    walk(tree, (node) => {
      if (node.type === 'link' || node.type === 'definition')
        result.links.push(node.url);
      if (
        node.type === 'mdxJsxFlowElement' ||
        node.type === 'mdxJsxTextElement'
      ) {
        for (const attribute of node.attributes) {
          if (attribute.name !== 'href') continue;
          if (typeof attribute.value !== 'string')
            fail(`Use a static href for snapshot navigation: ${file}`);
          result.links.push(attribute.value);
        }
      }
      if (node.type !== 'mdxjsEsm') return;
      for (const declaration of node.data?.estree?.body ?? []) {
        const specifier = declaration.source?.value;
        if (
          typeof specifier !== 'string' ||
          !/\.mdx?(?:[?#]|$)/.test(specifier)
        )
          continue;
        if (!specifier.startsWith('.') || /[?#]/.test(specifier))
          fail(
            `Use a relative, explicit Markdown import: ${file}: ${specifier}`,
          );
        result.imports.push(
          documentPath(path.resolve(path.dirname(file), specifier)),
        );
      }
    });
    return result;
  }
  for (const page of pages) {
    const visited = new Set();
    function validate(file) {
      if (visited.has(file)) return;
      visited.add(file);
      const document = inspect(file);
      for (const href of document.links) {
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) continue;
        // Rspress resolves relative Markdown links from filesystem locations,
        // which differ from explicit addPages routes. Keep this first adapter
        // on public route links instead of silently publishing wrong targets.
        if (!href.startsWith('/'))
          fail(
            `Use an absolute site route for snapshot navigation: ${file}: ${href}`,
          );
        const target = new URL(
          href,
          `https://snapshot.invalid${page.routePath}`,
        );
        if (!allowedRoutes.has(target.pathname))
          fail(
            `Undeclared navigation target ${href} in ${file} (entry ${page.routePath})`,
          );
      }
      for (const imported of document.imports) validate(imported);
    }
    validate(page.filepath);
  }
  return Object.freeze({
    scope: manifest.scope,
    snapshot: manifest.snapshot,
    appliesTo: Object.freeze({ ...manifest.appliesTo }),
    pages: Object.freeze(pages),
    context: Object.freeze({ root, versionFile }),
  });
}
