# CI Checks

## Lockfile consistency

Run `bash scripts/ci/check-lockfile.sh` from the repository root to resolve
dependencies and compare `pnpm-lock.yaml` with the Git index. Keep lockfile
repair hints in this script. For a known pnpm resolution error, add its log
match and repair instructions to `report_resolution_hint`.

## Published page headings

Run the production build once and check its HTML and Markdown exports:

```bash
routes=$(mktemp)
LYNX_PAGE_ROUTES_FILE="$routes" pnpm run build
pnpm run check:page-headings "$routes"
```

The optional manifest records the real Rspress routes, languages, source
paths and page types, including pages excluded from search. Keep it
outside the published site. Pass the build output directory as the checker's
second argument if it differs from `doc_build`. Normal builds do not write a
manifest unless requested.

Only Markdown/MDX pages using `doc` (the default) or `doc-wide` are checked.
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
