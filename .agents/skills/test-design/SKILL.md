---
name: test-design
description: Design, write or review regression tests for features, bug fixes and refactors. Choose fixtures, examples and invariant-based checks, including property-based and metamorphic tests, and verify runner coverage.
---

# Design regression tests

Use [Writing regression tests](../../../CONTRIBUTING.md#writing-regression-tests)
for the choice of test method. Work within the changed behavior and its consumers.

1. Identify who would notice the failure and a plausible defect. Check the
   supported input domain against the caller and the implementation before
   assuming properties such as idempotence or round trips.
2. Start with a small fixture that forces the relevant branch. Vary one
   input and state what must change and what must stay fixed. Use a real
   published path when preserving that exact destination is the contract.
3. Challenge the assertion with a broken implementation. For example, a
   function that returns every MDN URL unchanged would preserve all fragments.
   Also check that switching to Chinese changes an English document URL to
   `zh-CN`, and that a different host stays untouched. Derive the expected
   URL independently of the localizer.
4. For a bug fix, run the case against the previous behavior when practical.
   Check that it fails for the intended reason, then run the fix. In review,
   flag assertions that still pass with the identified defect.
5. Verify which command selects the test locally and which workflow runs it.
   Check file extensions, globs, loaders and job prerequisites. Report any
   gap even if the focused command passes.

Use [audit-test-health](../audit-test-health/SKILL.md) when deciding whether
an existing requirement has expired or a test can be removed.
