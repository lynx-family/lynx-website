# OG image generation (build-time)

Generates Open Graph images entirely at build time — no runtime endpoint. Style
is "Gradient Flood": a full-bleed brand gradient per subsite, white logo, bold
headline. See `shared-og-config.ts` (repo root) for the single source of truth
shared with the theme.

## Outputs (`docs/public/og/`, git-ignored, regenerated each build)

- `covers/<lang>/<subsite>.png` — one shared cover per subsite (`guide`, `react`,
  `rspeedy`, `ui`, `ai`, `lynxtron`, `api`) per language (`en`/`zh`), reused
  across every URL in that subsite+language. Label is language-neutral; the
  description, footer URL, and "Documentation/文档" label localize.
- `blog/<lang>/<slug>.png` — a unique image per blog post (en + zh).
  The byline lists the post's `authors` and date, or only the date while
  `showAuthors` is false in `src/components/blog-avatar/byline.json`, the
  same switch that hides authors on blog pages.

Each image has a `<name>.png.meta.json` sidecar holding a hash of its inputs;
unchanged images are skipped on the next run. Bump `TEMPLATE_VERSION` in
`generate.ts` to force a full regen after a layout change.

## Pipeline

`satori` renders JSX-like templates → SVG, `@resvg/resvg-js` rasterizes → PNG.
Fonts are bundled locally (no network at build time).

## Commands

```bash
pnpm gen:og              # generate covers + blog images
pnpm gen:og -- --force   # ignore the cache and regenerate everything
pnpm gen:og:assets       # re-fetch + rasterize the vendored logos (rarely)
```

`gen:og` runs automatically before `rspress build` (see `package.json` and
`netlify.toml`).

## Vendored binaries (committed)

- `fonts/` — Inter (Latin; matches the site's `--rp-font-family-base`, fontsource
  static TTF), JetBrains Mono (URLs), Noto Sans (Latin fallback) and Noto Sans SC
  (CJK, from notofonts/noto-cjk SubsetOTF — required for Chinese blog titles).
  satori needs raw `ttf`/`otf` (not `woff2`).
- `assets/<filename>` — each subsite's logo, pre-rasterized to a uniform white
  silhouette so it reads on the gradient. Most filenames match the cover id;
  the UI cover intentionally keeps `lynx-ui.png` for brand continuity even
  though the docs route is `/ui`. Exceptions keep their native colors
  (`native: true`): the two-tone lynx-ui hex and the detailed Rspeedy crab
  mascot, which a flat silhouette would reduce to a featureless blob. Produced
  by `prepare-assets.mjs` from the `logo.dark` artwork in
  `shared-route-config.ts`; committed so the build stays offline.

## OG meta tags

Injected per-page by the theme (`theme/OgHead.tsx`) using the deterministic
`selectOg()` route classifier — not by a global plugin — so each route gets its
own `og:image` and canonical URL with no duplicate tags.

The host-owned `@og-config` adapter implements `selectOg(pathname, lang)`.
It selects a file and returns its public `imagePath` under the host's
declared `OG_BASE` (an empty prefix for root). Blog index aliases are passed
as directory routes. The shared theme replaces the declared prefix with the
actual Rspress mount exactly once for blog images, including the guide cover
on the blog index. Hosts do not need a third argument or access to the router
in their adapter. Canonicals, `og:url` and non-blog images retain their
declared-home URLs. For example, when the declared home is `/` and the build
is mounted at `/next/`, the image for `/zh/blog/new` is served at
`/next/og/blog/zh/new.png`, and its canonical stays at `/zh/blog/new`.

If a blog image path falls outside the declared home, the theme omits
`og:image` and `twitter:image` so the article remains readable. Run the
[published image check](../ci/README.md#blog-share-images) against the
host build to catch missing tags and assets before deployment.

The Blog browser tests run the same generator with
`--docs-root <directory>` to publish images alongside fixture articles.
