# Host routing defaults

The host's [`@route-config` adapter](../../../shared-route-config.ts) passes
its own version metadata to `resolveRouteConfig` from the [versioning entry](./index.ts).
It chooses which named exports to expose. Shared components can keep using an
older adapter; coordinate a new required import with each host before using it.

- `SITE_BASE` is the `docs_link` of the first entry matching `current_version`,
  preserved as written. `SITE_ROLE` uses that home and version. `SITE_BASE_PREFIX`
  removes the trailing slash so callers can append `/guide/…` (`/` becomes `''`).
- `BLOG_BASE` defaults to the first `developing` entry's home, normalized the
  same way. Release sites link there because their own blog stops updating at
  the branch cut. Pass `{ blogHome: '/' }` to use the root site's `/blog/…` and
  `/rss/…` instead. With an explicit blog home no developing entry is required.
  `BLOG_IS_CROSS_VERSION` compares the resulting blog and site prefixes.

Each selected home must be a rooted path, such as `/` or `/next/`, without an
origin, query, or fragment. Only `blogHome` can be overridden; the current
version must always have its own home. The host configures its Rspress mount,
OG URLs and subsite catalog separately. Serving `next` at `/next/` while its
declared home is `/` leaves its role `mainline`.
