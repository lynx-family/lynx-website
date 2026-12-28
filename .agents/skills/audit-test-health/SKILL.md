---
name: audit-test-health
description: Identify stale assertions and one-off release or migration checks during routine test cleanup.
---

# Audit test health

1. Start with `git ls-files`. Include package tests, Python and shell tests, and standalone checks invoked by `.github/workflows/`. Trace runners through package scripts and workflow globs; run a suspected stale case before editing.
2. For each suspect assertion, name the regression a reader, contributor, or downstream site would notice. Check the owning source, its consumers, and `git log -p -- <path>` for the decision that introduced or superseded it. A failing test or missing CI entry alone does not establish expiry.
3. Ask whether an ordinary blog edit, package release, or equivalent refactor would fail the assertion. If the behavior still matters, keep it and use controlled inputs. Keep checks against live data when that data **is** the contract (e.g. published redirects). Remove an assertion only if the requirement ended or another check covers the same failure.
4. Report the path and assertion, evidence, and recommended action. For cleanup, remove orphaned fixtures and runner references, run the affected commands and `git diff --check`, and distinguish verified changes from remaining candidates.
