---
name: verify-sdk-dependencies
description: Check guide dependencies for each Lynx SDK release.
---

# Verify SDK dependencies for a website release

Start from the target Lynx release tag or branch. Use Explorer at that same
revision to see which dependency versions the example app uses. Compare those
with the site's [SDK metadata](../../../docs/public/version.json) and
[guide defaults](../../../dependency-versions.json). Keep values that still meet
the release requirements.

## Check the release

- **Lynx and PrimJS:** Confirm `LYNX_VERSION` against the published SDK.
  Check `PRIMJS_VERSION` against the engine dependency declared for that SDK
  on the platforms that use it. PrimJS can have a different version from Lynx.
- **iOS:** In [Lynx Specs](https://github.com/lynx-family/Specs), verify the
  target `-dev` podspec for all four pods named in the development guide:
  `Lynx`, `LynxDevtool`, `LynxService`, and `XElement`.
  Verify that switching versions keeps the Podfile's chosen subspecs, such as
  `LynxService/Devtool`.
- **Android:** In [Maven Central](https://repo.maven.apache.org/maven2/org/lynxsdk/lynx/),
  check the dev artifacts for `lynx` and `lynx-trace`. Resolve the dev example
  with Gradle and confirm `lynx-devtool` and `lynx-jssdk` retain their release
  versions. For XElement, start with `explorer/android/lynx_explorer/build.gradle`
  in the Lynx checkout and follow the component dependencies:
  - **SVG:** `xelement-svg` brings in `servalsvg`. Check `ANDROID_SERVALSVG`
    against the version in the published `xelement-svg` POM.
  - **Markdown:** The host supplies `serval_markdown` for rendering and
    `lynxtextra` for text layout. Compare `ANDROID_SERVAL_MARKDOWN` and
    `ANDROID_LYNXTEXTRA` with Explorer's explicit declarations.
  - **AnimaX:** The aggregate `xelement` package includes `xelement-animax`.
    Its POM selects `animax-sdk`, `animax-napi`, and `animax-textra` at the
    AnimaX version. `animax-textra` in turn requests its own version of
    `lynxtextra`, the same library the Markdown example declares. Compare the
    Gradle result for that library with the aggregate package and with Markdown
    installed individually. If they differ, `dependencyInsight` shows which
    package requested each version.
- **HarmonyOS:** Update the website's SDK baseline on the normal schedule.
  Check whether both [`@lynx/lynx`](https://ohpm.openharmony.cn/ohpm/@lynx/lynx)
  and [`@lynx/lynx_devtool`](https://ohpm.openharmony.cn/ohpm/@lynx/lynx_devtool)
  list the target `-dev` version on OHPM. If either is missing, note it in
  the release PR and proceed. The [development guide](../../../docs/en/guide/start/integrate-lynx-dev-version.mdx)
  already tells readers to wait for both packages or use an earlier matching
  release; an OHPM publication delay needs no guide edit.

Revisit versions chosen solely for a tutorial when its code or host
requirements change, or a reader reports a compatibility issue. For example,
`ANDROID_APPCOMPAT` supplies the tutorial's `AppCompatEditText`, and
`HARMONY_IMAGEKNIFE` supplies its custom resource fetcher. Neither needs a
version bump just because the SDK changed.

## Report the result

Prepare a short **Verification** paragraph for the website PR that updates the
SDK baseline. If no PR is open yet, return the paragraph ready to paste into
its description. State which target was checked, which defaults changed or
stayed valid, and link the package evidence. Distinguish registry checks from
dependency resolution and device tests; only report checks actually run.

For an unavailable package, give the exact coordinate, version, registry link,
and date checked in that paragraph.
