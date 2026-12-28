import type { DefaultTreeAdapterTypes } from 'parse5';
import {
  decodeEscapes,
  generatedLinkResolver,
  normalizeGeneratedRoute,
  type GeneratedPage,
} from './generated-html.mts';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';

type PageAnchors = {
  filename: string;
  ids: Set<string>;
  links: { route: string; raw: string }[];
  embedsSpec: boolean;
};

// Keep only anchor data between pages. A link may precede its target page.
export class InternalAnchors {
  private readonly pages = new Map<string, PageAnchors>();
  private readonly conflicts: string[] = [];

  add(document: DefaultTreeAdapterTypes.Document, page: GeneratedPage) {
    const route = normalizeGeneratedRoute(page.pagePath);
    const previous = this.pages.get(route);
    if (previous) {
      this.conflicts.push(
        `Duplicate generated HTML route ${route}: ${previous.filename} and ${page.pagePath}. See https://rspress.rs/guide/basic/conventional-route`,
      );
      return;
    }
    const hrefs: string[] = [];
    const frames: string[] = [];
    let baseHref: string | undefined;
    const ids = new Set<string>();
    const links: PageAnchors['links'] = [];
    const specViewer = route === '/guide/spec' || route === '/zh/guide/spec';

    const stack: DefaultTreeAdapterTypes.Node[] = [document];
    while (stack.length) {
      const node = stack.pop()!;
      if ('attrs' in node) {
        const attr = (name: string, namespace?: string) =>
          node.attrs.find((a) => a.name === name && a.namespace === namespace)
            ?.value;
        const id = attr('id');
        if (id) ids.add(id);
        if (node.tagName === 'a' || node.tagName === 'area') {
          const name = attr('name');
          if (
            name &&
            node.tagName === 'a' &&
            node.namespaceURI === HTML_NAMESPACE
          )
            ids.add(name);
          const href =
            attr('href') ??
            (node.namespaceURI === SVG_NAMESPACE
              ? attr('href', XLINK_NAMESPACE)
              : undefined);
          if (href?.includes('#')) hrefs.push(href);
        } else if (
          node.tagName === 'base' &&
          node.namespaceURI === HTML_NAMESPACE
        ) {
          baseHref ??= attr('href');
        } else if (specViewer && node.tagName === 'iframe') {
          const src = attr('src');
          if (src) frames.push(src);
        }
      }
      if ('childNodes' in node) {
        for (let i = node.childNodes.length - 1; i >= 0; i--)
          stack.push(node.childNodes[i]);
      }
    }
    // The first base href in tree order applies even to earlier links.
    const resolve = generatedLinkResolver(page, baseHref);
    for (const href of hrefs) {
      const target = resolve(href);
      if (!target?.hash) continue;
      // Text fragment directives are handled by the browser.
      const raw = target.hash.slice(1).split(':~:')[0];
      if (raw) links.push({ route: target.route, raw });
    }
    // Only the spec viewers forward the outer hash to this iframe.
    const embedsSpec = frames.some(
      (src) => resolve(src)?.route === '/living-spec',
    );
    this.pages.set(route, { filename: page.pagePath, ids, links, embedsSpec });
  }

  private missing() {
    const findings = new Set<string>();
    for (const [source, { links }] of this.pages) {
      for (const { route, raw } of links) {
        const target = this.pages.get(route);
        // Only generated HTML can supply an inventory of fragment targets.
        if (!target) continue;
        const spec = target.embedsSpec
          ? this.pages.get('/living-spec')
          : undefined;
        if (target.ids.has(raw) || spec?.ids.has(raw)) continue;
        // Like browser fragment lookup, decode valid escapes even when others
        // are malformed. querystring.unescape preserves literal plus signs.
        const id = decodeEscapes(raw);
        if (
          id.toLowerCase() === 'top' ||
          target.ids.has(id) ||
          spec?.ids.has(id)
        )
          continue;
        findings.add(`${source} -> ${route}#${id}`);
      }
    }
    return findings;
  }

  check(allowlist: Record<string, string> = {}) {
    if (this.conflicts.length)
      return { errors: this.conflicts, allowed: [], warnings: [] };
    const missing = this.missing();
    const allowed: string[] = [];
    const warnings: string[] = [];
    for (const [link, reason] of Object.entries(allowlist)) {
      if (missing.delete(link)) {
        allowed.push(`${link} (${reason})`);
      } else {
        warnings.push(
          `scripts/ci/internal-anchor-allowlist.json: remove stale entry "${link}"`,
        );
      }
    }
    const errors = [...missing]
      .sort()
      .map((link) => `Missing internal anchor: ${link}`);
    return { errors, allowed, warnings };
  }
}
