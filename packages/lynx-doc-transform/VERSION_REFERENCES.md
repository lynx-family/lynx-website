# Version references in documentation

Choose the reference that matches what the reader needs:

- **A version in a command or code snippet:** use `{{version:KEY}}` in Markdown
  or MDX inline code or code blocks. The [Autolink guide](../../docs/en/guide/autolink.mdx)
  uses the same binding in a Gradle declaration and a `gem install` command.
  The compiler does not expand these tokens in ordinary prose.
- **A release link or QR code in an MDX page:** use the
  [version-aware components](../../src/components/version-resolver/README.md#documentation-api).
  For example, `<VersionLink resource="lynx.releases.tag" />` can appear in a
  sentence. The resolver supplies the release tag when the author omits it;
  `VersionQRCode` uses the same resolver for its target URL.

Authors reference a binding key or a resource rather than importing a data
file. Today the OSS site supplies `LYNX_VERSION` from
[`version.json`](../../docs/public/version.json) as the resolver's default tag.
Code bindings use the [dependency version manifest](../../dependency-versions.json)
described below. Changing where the site obtains a version need not change
the documents that reference it.

Runnable examples
displayed by [`<Go>`](../../src/components/go/README.md) manage their dependencies
in their own projects. External code snippets included with `file=` also keep
their source text.

## Which dependencies belong in the code binding manifest?

| What the reader declares                                       | How to handle it                                                                                                                                                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A package that follows an SDK release                          | Use the binding for that release. For example, Android `xelement-svg` follows Lynx.                                                                                                                                                    |
| An independently released component or third-party library     | If the guide maintains an explicit version, it can have its own key. For example, `servalsvg` has its own release cycle. ViewPager2 is a host dependency for the Android `<refresh>` recipe; its version does not apply to every host. |
| Nothing: the package manager supplies the library transitively | Check the resolved version when verifying a release. For example, Gradle brings in `refresh-layout-kernel` through `xelement-refresh`; that alone does not warrant a key or a host installation step.                                  |

Keep dependencies used only to build the website in the owning package's
`package.json`.

## Where to update a version

| Manifest entry | Update                                                                                                                                                     | Example                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `from`         | Change the named field in the consuming site's [version.json](../../docs/public/version.json). An optional `suffix` is appended when the example is built. | `LYNX` and `LYNX_DEV` share `LYNX_VERSION`; `PRIMJS` reads `PRIMJS_VERSION`. |
| `value`        | Change the independently maintained version in [dependency-versions.json](../../dependency-versions.json).                                                 | Android ServalSVG, LynxTextra, and Serval Markdown.                          |

Before changing a recommendation, verify that the package is published at the
specified version.

When changing the site's target SDK, use the [SDK dependency verification skill](../../.agents/skills/verify-sdk-dependencies/SKILL.md).
Summarize the results and any unavailable packages in the website release PR description under **Verification**.

## Adding a binding

Keep the published namespace when identifying a third-party package: use the
full Maven `groupId:artifactId` or the scoped `@scope/name` for an npm or OHPM
package. For example, `com.facebook.fresco:animated-gif` identifies the Fresco
module; `animated-gif` alone does not.

Name the binding for what gets upgraded together. The five Fresco modules
share `ANDROID_FRESCO` because they follow the same release; each retains its
full Gradle coordinate. Matching version numbers alone do not justify a shared key.

Use the same binding in the corresponding code snippets in both languages, such as
`org.lynxsdk.lynx:servalsvg:{{version:ANDROID_SERVALSVG}}` in Gradle.
Preserve the examples' original scope:
an individual component recipe may declare a renderer that an aggregate
package already supplies.

Downstream sites should read the manifest from the same OSS revision as the
Markdown sources. They inherit its independent versions unless they override individual
keys; they still supply their own SDK metadata. Confirm that consumers can
resolve a new key before publishing shared snippets that use it.

Run `pnpm run prepare` and `pnpm run build`, then check the affected English
and Chinese pages in `doc_build/` as both HTML and Markdown. For plugin
options, supported code regions, and compatibility with legacy bindings, see
the [transform package guide](./README.md#documentation-version-bindings).
