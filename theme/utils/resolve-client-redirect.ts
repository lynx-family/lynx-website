type Destination = { to: string; navigation?: 'router' | 'document' };
export type ClientRedirectRule = Destination & { from: string };
type RouteLocation = Pick<Location, 'pathname' | 'search' | 'hash'>;

export type ClientRedirectTarget =
  | { navigation: 'router'; to: RouteLocation }
  | { navigation: 'document'; href: string };

function resolveTarget(
  location: RouteLocation,
  { navigation = 'router', to }: Destination,
  replacement: string,
): ClientRedirectTarget | undefined {
  // Split before inheriting: a '?' inside the target fragment is not a query.
  const parts = /^([^?#]+)(\?[^#]*)?(#.*)?$/.exec(replacement);
  if (!parts) return;
  const [, pathname, query = location.search, fragment = location.hash] = parts;
  const search = query === '?' ? '' : query;
  const hash = fragment === '#' ? '' : fragment;
  const internal = pathname.startsWith('/') && !pathname.startsWith('//');
  if (/[\\\s]/.test(pathname)) return;

  if (navigation === 'router') {
    if (!internal) return;
    if (
      pathname === location.pathname &&
      search === location.search &&
      hash === location.hash
    )
      return;
    return { navigation, to: { pathname, search, hash } };
  }

  const href = pathname + search + hash;
  if (!internal) {
    // Captures may select a page, never the target origin. External origins
    // must appear literally in the host's rule.
    if (!/^https?:\/\//i.test(to)) return;
    try {
      if (new URL(href).origin !== new URL(to).origin) return;
    } catch {
      return;
    }
  }
  // Only the browser knows whether this public address is the current document.
  return { navigation, href };
}

/** Resolve ordered rules, or a destination already selected by a host lookup. */
export function resolveClientRedirect(
  location: RouteLocation,
  rulesOrDestination: readonly ClientRedirectRule[] | Destination,
): ClientRedirectTarget | undefined {
  if ('to' in rulesOrDestination)
    return resolveTarget(location, rulesOrDestination, rulesOrDestination.to);
  for (const rule of rulesOrDestination) {
    const pattern = new RegExp(rule.from);
    if (pattern.test(location.pathname)) {
      return resolveTarget(
        location,
        rule,
        location.pathname.replace(pattern, rule.to),
      );
    }
  }
}
