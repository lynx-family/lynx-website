# Netlify deployment and routing

Use the path readers see in the browser as the Rspress `base`. In the
split-site setup, [shared-route-config.ts](../shared-route-config.ts) reads
the current site's `docs_link` from [version.json](../docs/public/version.json).
The root has an empty `SITE_BASE_PREFIX`. A development build uses `/next`
and a numbered archive uses its own prefix, such as `/4.2`.

## How a page loads its assets

Consider a release served at the root and a 4.2 archive mounted at `/4.2/`.
The production [netlify.toml](../netlify.toml) on the incoming release
forwards requests using a rule like this one.

```toml
[[redirects]]
  from = "/4.2/*"
  to = "https://release-4-2--lynx-doc.netlify.app/:splat"
  status = 200
```

Only the part matched by `*` goes into `:splat`. The browser keeps the
public URL. Each link or asset starting with `/` resolves against that
URL's origin, so each request needs its own version prefix.

```text
Browser requests     /4.2/guide/start/quick-start
                              │
                              │ Production proxy strips /4.2
                              ▼
Archive receives     /guide/start/quick-start
                              │
                              │ HTML built with base = /4.2/
                              ▼
HTML references      /4.2/static/css/styles.css
                              │
                              │ Browser requests CSS through production
                              ▼
Archive receives     /static/css/styles.css
```

If the archive still uses a root build, its HTML can return 200 while
`/static/css/styles.css` goes to the new release. Navigation links can
also take readers out of the archive.

## Direct visits to a branch or preview

A direct visit bypasses production. The archive's own `netlify.toml`
therefore needs a local rewrite for prefixed pages and assets.

```toml
[[redirects]]
  from = "/4.2/*"
  to = "/:splat"
  status = 200
```

```text
                  GET /4.2/foo
                       │
          ┌────────────┴────────────┐
          │                         │
      lynxjs.org             Branch or PR preview
    Production proxy         Archive local rewrite
    strips /4.2              strips /4.2
          │                         │
          └────────────┬────────────┘
                       ▼
              Archive path /foo
                       ▼
             doc_build/foo.html
```

Each path strips the prefix once. Production already sends `/foo` to the
archive, so that request skips the archive's `/4.2/*` rule.

## Guide and Learn entry URLs

The build generates exact 302 rules for `/guide` and `/learn` from
`SECTION_ENTRIES` in [the site path definitions](../src/lib/site-paths.ts).
These paths already include the language; Netlify adds the public mount.
For example, `/next/zh/guide?explorer-platform=android` redirects to
`/next/zh/guide/start/quick-start?explorer-platform=android`, so Quick Start
opens with the Android instructions selected. The Learn entry, `/next/zh/learn`,
redirects to `/next/zh/learn/gallery`. Both entries match with or without a trailing slash.
Rspress normally reloads the document when a link points to an unknown route.
The theme resolves section links to the published page before navigation. If
code calls the router directly with a short URL, the not-found layout replaces
that entry with the same destination. Both paths keep the mount, query and
fragment; Back returns to the referring page. Unknown children have no alias.
The nav still links directly to the article.
When changing a landing page, update the site path definitions and the localized nav
links. The production build checks the resolved menus and the generated HTML
routes. Menu labels, grouping and active-match expressions do not define redirects.

A redirect source must not also be a generated page. For example, to publish
`guide/index.mdx`, remove the Guide redirect so Netlify serves the overview.
Every destination must be a generated page, so section redirects cannot target
another section redirect.

The root build owns unprefixed entries. It lets the production proxy send
`/next/` requests to the development build, which handles both stripped
and prefixed paths and restores `/next` in the destination. When two
mainline builds share a declared home, pass the actual public mount to
`sectionEntryRedirects` for each build. Check the destination on an archive
before enabling these entries there.

## Legacy shared pages

A local rewrite looks for a file without starting the redirect rules over.
The old virtual pages under `/{ai,react,rspeedy,lynx-ui}/start/` have no
file on current builds. Match them before the catch-all. Keep these four
historical prefixes independent of the current navigation.
The Netlify build runs [the generator](./shared-page-redirects.ts) after
`pnpm build`. Netlify reads `doc_build/_redirects` before `netlify.toml`,
giving exact bookmarks priority over broader Rspeedy and lynx-ui rules.

| Historical name                | Destination on the same mount               |
| ------------------------------ | ------------------------------------------- |
| `quick-start`                  | `/guide/start/quick-start`                  |
| `integrate-with-existing-apps` | `/guide/start/integrate-with-existing-apps` |
| `tutorial-gallery`             | `/learn/gallery`                            |
| `tutorial-product-detail`      | `/learn/product-detail`                     |

For example, both `/react/start/tutorial-gallery` from the proxy and
`/4.2/react/start/tutorial-gallery` on the archive host redirect directly
to `/4.2/learn/gallery`. Production also handles explicit `/next/` bookmarks
before forwarding requests to main. Preserve the locale and any `.html`
or `.md` suffix.

Only these four names were shared. Incidental aliases such as
`/react/start/build-with-app-framework` lose the old wildcard redirect.
Keep earlier archives that still serve the virtual pages unchanged.

## Release checks

1. Update the site's version metadata and keep the redirect generation
   step in the Netlify build command. CI runs the redirect tests in
   the `Validate` job. To run them locally, use
   `node --import tsx --test netlify/shared-page-redirects.test.ts`.
2. Check which deployment the incoming production proxy actually targets.
   A successful archive preview only verifies that preview. Test through
   the proxy as well as directly on the archive host.
3. Inspect the first redirect and the final page for English and Chinese
   bookmarks, including query strings and Markdown links. Reload a deep
   link, check CSS and JavaScript responses, and follow a sidebar link
   after the client router starts. Confirm the archive prefix survives.
