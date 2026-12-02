/**
 * Inspect literal `@import`/`@use`/`@forward` dependencies in CSS, SCSS and Less.
 * Lookup follows directive semantics: exact CSS URLs, Sass partials, plain Less.
 * Registered website aliases are not stylesheet entry points.
 * Recognized packages/remote styles are external build inputs; unknown bare
 * requests fail local lookup. This is not the full Sass/Less compiler resolver.
 * Sass import-only precedence and Less optional-import semantics are not modeled.
 * Dependency interpolation and composes-from fail as unsupported; .sass is
 * prohibited by project policy. Declaration url() assets and dependencies
 * inside external packages/remote styles are outside this check.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import postcss from 'postcss';
import less from 'postcss-less';
import scss from 'postcss-scss';
import valueParser from 'postcss-value-parser';
import { isRelativeRequest, matchingAlias, resourcePath } from './corpus.js';
import type { AliasContract } from './types.js';

export type StyleResolution = 'css' | 'sass' | 'less';

export interface StyleRequest {
  specifier: string;
  line: number;
  styleResolution: StyleResolution;
}

export function stylesheetImports(
  file: string,
  content: string,
): StyleRequest[] {
  if (file.endsWith('.sass'))
    throw new Error(
      `${file}: indented Sass is not supported by the source check`,
    );
  const root = file.endsWith('.less')
    ? less.parse(content, { from: file })
    : file.endsWith('.scss')
      ? scss.parse(content, { from: file })
      : postcss.parse(content, { from: file });
  const result: StyleRequest[] = [];
  // Parse stylesheet structure first, then the directive's value tokens.
  // This avoids treating comments, quoted commas or nested configuration values
  // as extra module requests. Ordinary declaration url() values are not visited.
  root.walkAtRules((rule) => {
    const sassModule =
      file.endsWith('.scss') && ['use', 'forward'].includes(rule.name);
    const sassImport = file.endsWith('.scss') && rule.name === 'import';
    if (
      !sassModule &&
      !(file.endsWith('.less')
        ? rule.name === 'import'
        : rule.name.toLowerCase() === 'import')
    )
      return;
    let nodes = valueParser(rule.params).nodes.filter(
      (node) => !['space', 'comment'].includes(node.type),
    );
    // Less @import (reference), (optional), etc. are still dependencies.
    const options =
      file.endsWith('.less') &&
      nodes[0]?.type === 'function' &&
      nodes[0].value === ''
        ? nodes[0].nodes.map((node) => node.value)
        : [];
    if (options.length) nodes = nodes.slice(1);
    const groups: (typeof nodes)[] = [[]];
    for (const [index, node] of nodes.entries()) {
      // Only legacy Sass imports can list multiple paths. A comma before a
      // media word (screen, print) belongs to the conditions of one CSS URL.
      const next = nodes[index + 1];
      if (
        sassImport &&
        node.type === 'div' &&
        node.value === ',' &&
        (next?.type === 'string' ||
          (next?.type === 'function' && next.value.toLowerCase() === 'url'))
      )
        groups.push([]);
      else groups.at(-1)!.push(node);
    }
    for (const group of groups) {
      let node = group[0];
      const url =
        node?.type === 'function' && node.value.toLowerCase() === 'url';
      if (url && node?.type === 'function') {
        const values = node.nodes.filter(
          (entry) => !['space', 'comment'].includes(entry.type),
        );
        node = values.length === 1 ? values[0] : undefined;
      }
      if (
        !node ||
        !['string', 'word'].includes(node.type) ||
        /[$ {}\\]/.test(node.value) ||
        ('unclosed' in node && node.unclosed)
      )
        throw new Error(
          `${file}:${rule.source?.start?.line ?? 1}: stylesheet dependency must be a literal path`,
        );
      // Conditions, namespaces and configuration follow the one module path.
      if (group[1]?.type === 'word' && ['+', '~'].includes(group[1].value))
        throw new Error(
          `${file}: computed stylesheet dependency is unsupported`,
        );
      result.push({
        specifier: node.value,
        line: rule.source?.start?.line ?? 1,
        styleResolution: sassModule
          ? 'sass'
          : sassImport && !url && !/\.css$/i.test(node.value) && !group[1]
            ? 'sass'
            : file.endsWith('.less') &&
                !options.includes('css') &&
                (options.includes('less') || !/\.css$/i.test(node.value))
              ? 'less'
              : 'css',
      });
    }
  });
  root.walkDecls('composes', (declaration) => {
    if (/\bfrom\b/.test(declaration.value))
      throw new Error(
        `${file}: CSS Modules composes-from dependencies are not supported by the source check`,
      );
  });
  return result;
}

/** Bounded local lookup; only Sass modules use underscore partial candidates. */
export function localStylesheet(
  cwd: string,
  importer: string,
  request: string,
  resolution: StyleResolution = importer.endsWith('.less')
    ? 'less'
    : importer.endsWith('.scss')
      ? 'sass'
      : 'css',
): string | undefined {
  const target = path.resolve(
    cwd,
    path.dirname(importer),
    resourcePath(request),
  );
  // Sass appends stylesheet extensions to dotted names such as palette.dark.
  // Reuse this distinction for directory candidates; CSS lookup remains exact.
  const extended =
    resolution === 'sass'
      ? /\.(?:scss|sass|css)$/.test(target)
      : !!path.extname(target);
  const extensions =
    resolution === 'css' || extended
      ? ['']
      : resolution === 'less'
        ? ['.less', '.css']
        : ['.scss', '.sass', '.css'];
  // For "./palette", inspect palette.scss, _palette.scss and directory entries
  // such as palette/_index.scss. This is a bounded local lookup, not execution
  // of Sass/Less interpolation, load paths or custom importers.
  const candidates = extensions.flatMap((extension) => {
    const full = target + extension;
    return resolution === 'sass'
      ? [full, path.join(path.dirname(full), `_${path.basename(full)}`)]
      : [full];
  });
  if (resolution !== 'css' && !extended)
    candidates.push(
      ...extensions.flatMap((extension) =>
        resolution === 'sass'
          ? [
              path.join(target, `index${extension}`),
              path.join(target, `_index${extension}`),
            ]
          : [path.join(target, `index${extension}`)],
      ),
    );
  const matches = [...new Set(candidates)].filter(
    (file) => existsSync(file) && statSync(file).isFile(),
  );
  if (matches.length > 1)
    // Do not guess which candidate a richer stylesheet toolchain would choose.
    throw new Error(`${importer}: ambiguous stylesheet target '${request}'`);
  return matches[0];
}

/**
 * Share classification between runtime and documentation without resolving or
 * executing package code. Local bare Sass/Less paths take precedence over npm
 * identity; manifest declarations and installed package manifests establish
 * external inputs, whose compiler-specific subpaths are left to the build.
 */
export function stylesheetDependency(
  cwd: string,
  importer: string,
  specifier: string,
  aliases: readonly AliasContract[],
  resolution?: StyleResolution,
): {
  external: boolean;
  relative: boolean;
  target?: string;
  specifier: string;
} {
  const request = resourcePath(specifier);
  if (request.includes('!'))
    throw new Error(
      'absolute paths and inline loader requests have no portable unit contract',
    );
  if (/^https?:/i.test(request) || /^(?:sass:|data:|\/\/)/.test(request))
    return { external: true, relative: false, specifier };
  if (path.isAbsolute(request))
    throw new Error(
      'absolute paths and inline loader requests have no portable unit contract',
    );
  const tilde = request.startsWith('~');
  const bare = tilde ? request.slice(1) : request;
  const alias = matchingAlias(bare, aliases);
  if (alias)
    throw new Error(
      `stylesheet directives cannot use website alias "${alias.specifier}" (${specifier})`,
    );
  if (tilde && (/^[./]/.test(bare) || /(?:^|\/)\.\.(?:\/|$)/.test(bare)))
    throw new Error(
      'tilde stylesheet requests must name packages, not local paths',
    );
  const target = tilde
    ? undefined
    : localStylesheet(cwd, importer, request, resolution);
  const relative = isRelativeRequest(request);
  if (!target && !relative && !/(?:^|\/)\.\.(?:\/|$)|\\/.test(bare)) {
    const packageName = bare.startsWith('@')
      ? bare.split('/').slice(0, 2).join('/')
      : bare.split('/')[0]!;
    const manifest = JSON.parse(
      readFileSync(path.join(cwd, 'package.json'), 'utf8'),
    );
    const declared = [
      'dependencies',
      'devDependencies',
      'peerDependencies',
      'optionalDependencies',
    ].some((field) => Object.hasOwn(manifest[field] ?? {}, packageName));
    const installed = createRequire(path.resolve(cwd, importer))
      .resolve.paths(packageName)
      ?.some((root) =>
        existsSync(path.join(root, packageName, 'package.json')),
      );
    if (declared || installed)
      return { external: true, relative: false, specifier };
  }
  if (tilde)
    throw new Error('tilde stylesheet package is not declared or installed');
  return {
    external: false,
    relative: true,
    target,
    // A bare local stylesheet still has a relative boundary. Preserve the raw
    // request in diagnostics while policy receives the normalized local path.
    specifier: relative ? specifier : `./${specifier}`,
  };
}
