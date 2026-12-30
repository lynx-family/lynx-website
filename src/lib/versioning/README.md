# Site routing

The host's [`@route-config` adapter](../../../shared-route-config.ts) passes
its own version metadata to `resolveSiteRouting` from the [versioning entry](./index.ts)
and exports the result as `siteRouting`. Shared theme code reads that object;
existing named exports remain available to their callers.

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

## Blog destinations

Leave `blogHome` unset on both Mainline builds. With a declared home of
`/`, a reader at `/next/zh/` opens `/next/zh/blog/` and sees the latest
visible Chinese post in that build. The root build can still be serving
an older revision. Neither needs to read the other's feed.

An explicit `{ blogHome: '/' }` on the same mounted build sends the Blog
entry to `/zh/blog/` and the default latest badge to the root Chinese feed.
If that feed is unavailable, the generic badge opens the root list. A
direct visit to `/next/zh/blog/` still shows local cards. Their links,
**All Posts**, pinned posts and fixed article links stay on `/next/`.

The resolver records an explicit choice as `siteRouting.BLOG_HOME_EXPLICIT`
only when supplied. Pass the resolved object through the host adapter intact.
The two existing blog fields alone can be identical in both cases.
[Blog routing](../blog-routing.ts) compares destinations with the actual
mount for navigation. Native cards need the public href, while Router links
take the mount-relative route. Stable and archive builds continue to use
their configured blog for both entries and posts, including local pins.

Language switches stay on the current build, including archive pages.
For example, switching languages on `/4.2/blog/post` opens
`/4.2/zh/blog/post` even when **All Posts** opens `/next/blog/`.
The theme leaves alternate links to Rspress. For native anchors and feed
requests, use [`getBlogLinks()`](../blog-links.ts) to select `entry` or
`posts` without applying a mount in the component.

## Blog publication

RSS and share images describe the build that serves the page. An explicit
`blogHome` can send the default badge to another feed while the local Blog
index still advertises its own feed. Let the RSS plugin resolve URLs from
`siteOrigin` and the build's `base`. Keep item GUIDs mount-relative so existing
subscribers and older badges recognize the same article across builds.

The list and feed share `isVisibleBlogPost`. Localized index pages use
`link-rss` to advertise their channel without becoming feed items. A channel
with no visible posts still publishes a valid empty RSS document, so readers
can subscribe before the first article is published.

When upgrading `@rspress/plugin-rss`, try the
[localized feed test](../../../scripts/build/blog-navigation.browser.test.mjs)
with the native plugin alone. Once it emits a valid empty RSS 2.0 channel
and preserves the other locale's posts, remove the fallback in
[`pluginBlogRss`](../../../scripts/build/plugin-blog-rss.ts) and the direct
`feed` dependency together.
