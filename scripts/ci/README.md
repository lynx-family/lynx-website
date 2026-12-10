# CI Checks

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
