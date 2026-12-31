# CI Checks

## Runtime directory names

Run `node scripts/ci/check-runtime-directory-names.mjs` from the repository
root after staging new paths. CI checks every directory segment in tracked
paths under `src/` and `theme/` against the [naming convention](../../src/README.md#ownership-and-naming)
before installing dependencies. Filenames are unrestricted by this check.

## Lockfile consistency

Run `bash scripts/ci/check-lockfile.sh` from the repository root to resolve
dependencies and compare `pnpm-lock.yaml` with the Git index. Keep lockfile
repair hints in this script. For a known pnpm resolution error, add its log
match and repair instructions to `report_resolution_hint`.

## Published page headings

Run the published page checks locally against one production build:

```bash
routes=$(mktemp)
LYNX_PAGE_ROUTES_FILE="$routes" pnpm run build
pnpm run check:published-pages "$routes"
```

Use `pnpm run check:page-headings "$routes"` for just the H1 check.
CI passes `--results "$RUNNER_TEMP/page-checks"` to `check:published-pages`
to write `headings.json`, `anchors.json` and `blogImages.json` from one scan.
Each CI step reports its own result even if another check fails. Without
`--results`, the local command prints all reports and fails if any check fails.

The optional manifest contains `siteUrl`, `base` and `routes`. Each route records
the Rspress path, language, source path and page type, including pages excluded
from search. Keep the manifest outside the published site and regenerate it
with the build being checked. Pass the output directory as the checker's second
argument if it differs from `doc_build`. Ordinary builds skip the anchor check.

The H1 check covers Markdown/MDX pages using `doc` (the default) or `doc-wide`.
Home, custom, blank and 404 layouts, non-routed fragments and copied static assets
are outside the document title contract. A document at an index URL is still checked.
The checker accepts a nonempty title in page content, including an imported
heading or a layout's frontmatter fallback. Notices may precede the H1.
The exact-route allowlist permits a missing H1 on the English and Chinese
Living Spec hosts (`/guide/spec`) and three existing empty placeholders:
`/guide/interaction/storage`, `/ui/faqs`, and `/ui/troubleshooting`. Remove
each placeholder exception when the page gains content or is retired. Empty
or duplicate headings and missing output files still fail on these routes.
Locale heading parity remains a separate source check.

## Blog share images

For every localized blog route in the manifest, including custom index layouts,
the scanner reads the initial HTML head, checks that OG and Twitter advertise
the same absolute image under the actual build mount, then verifies the PNG
signature in the published output. It uses local files, not the production
proxy: both `/og/blog/zh/new.png` at root and `/next/og/blog/zh/new.png` at
`/next/` must correspond to `og/blog/zh/new.png` in their respective outputs.

A downstream host can run the image report from this checkout after
installing dependencies. Use absolute paths to the host's own production
route manifest and output directory. Set `siteUrl` to the host origin and
`base` to the actual mount. Include all routes as described above, including
at least one documentation page and both localized blog indexes.

```bash
results=$(mktemp -d)
node scripts/ci/check-published-pages.mjs "$HOST_MANIFEST" "$HOST_OUT_DIR" --results "$results" &&
  node scripts/ci/report-page-check.mjs "$results/blogImages.json"
```

The report names the affected route when an adapter returns a path outside
its declared home and the theme omits the image tags. Run the reporting
step to fail CI on image errors.

## Internal anchor check

The published page check above reuses each parsed HTML document for anchor
validation. It uses the build's HTML file traversal for other layouts, the
Living Spec and copied HTML, including dot-prefixed files and directories.
These pages have no H1 requirement. An empty or missing output directory fails
the anchor check. Each normalized route must identify one HTML file. For
example, `foo.html` and `foo/index.html` conflict under the
[Rspress routing convention](https://rspress.rs/guide/basic/conventional-route).
The check reports both paths and skips fragment and allowlist diagnostics
until the conflict is fixed.

Missing fragments fail CI once per source and destination (`source -> target#id`).
Keep [internal-anchor-allowlist.json](./internal-anchor-allowlist.json) as
`{}` when there are no exceptions. Each temporary entry maps an exact
`source -> target#id` in synchronized documentation to the reason for the exception.
CI warns when an entry stops matching so Renovate can sync upstream fixes.
Remove stale entries promptly to catch regressions at the same links.

Run the fixtures with
`node --test scripts/build/generated-html.test.mts scripts/build/internal-anchors.test.mts scripts/ci/check-page-headings.test.mjs scripts/ci/check-published-pages.test.mjs`.

The check covers links between HTML pages emitted under the current site
base, including same-page links. Relative links resolve from the emitted
HTML filename. Clean URLs and explicit HTML links such as `/guide#intro`
and `/guide.html#intro` share the same anchor inventory.

Resolve relative links before normalizing the target route. For example,
on a root deployment without a document base, the trailing slash in
`/foo/` determines where the browser looks for `bar`.

```text
Generated HTML: foo/index.html
    |
    +-- Index the current page
    |   normalizeGeneratedRoute('foo/index.html') -> /foo
    |
    +-- Resolve href="bar#id"
        new URL('bar#id', pageUrl) -> /foo/bar#id
        normalizeGeneratedRoute('/foo/bar') -> /foo/bar
        Look up "id" in /foo/bar
```

Each path segment is encoded as in the Rspress sitemap. SVG links use
`xlink:href` only when `href` is absent. The first HTML `<base href>` determines how
relative links resolve. If it fails to resolve to an HTTP or HTTPS URL,
the check uses the page URL. The deployment base determines which resolved
URLs are in scope. The check uses rendered IDs and named anchors so
nested headings and component output count. The English and Chinese spec
viewers also accept IDs in the Living Spec document they embed. Rspress
still checks Markdown page links. Its Markdown-only anchor check stays
disabled because it cannot see all these targets.

Other deployments, missing pages, and non-HTML resources are outside this
check. Links and targets created only after hydration are unavailable to
the build. Check the rendered source and destination before changing a
link, and fix synchronized content in its owning repository.

## Asset References

```bash
node --test scripts/ci/check-asset-urls.test.mjs
node scripts/ci/check-asset-urls.mjs
```

The checker reads `blocked-domains.txt`, which contains one lowercase domain
per line. A hostname is rejected when it equals a listed domain or ends with
`.` followed by that domain. Subdomains therefore need no separate entries.
Keep this file limited to domain names.

URL references are checked against their parsed hostname, including
protocol-relative URLs, escaped slashes, and URLs carried in query values.
Bare hostnames and suffix fragments are also checked for prose and
configuration references. Matching ignores hostname case and a trailing DNS
dot; prefixes and domain-like URL paths are not suffix matches. Diagnostics
contain file names, line numbers, and hostnames.

Without arguments, the checker enumerates Git-tracked files. It selects sources
by extension (including Bikeshed `.bs` and TOML) or by exact filename (such as
`.npmrc`, `LICENSE`, and `NOTICE`) before opening them. The shared lists are
`textExts` and `textNames` in `check-asset-urls.mjs`. The policy file itself,
symlinks, and deleted files are skipped.

Pass file paths to check a subset with the same policy:

```bash
node scripts/ci/check-asset-urls.mjs path/to/document.mdx netlify.toml
```

The pre-commit hook passes staged paths to the same checker, so it uses the
same file selection without enumerating the repository.
