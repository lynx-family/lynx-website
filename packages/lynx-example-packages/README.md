# Lynx Example Packages

This package manages the example dependencies used in the Lynx documentation website. It works in conjunction with the [build script](../../scripts/lynx-example.js) to generate static assets for the `<Go>` component.

## Workflow for Contributors

1.  **Add/Update Dependency**:
    Edit [`package.json`](./package.json) to add or update the example package version (e.g., `"@lynx-example/view": "0.6.4"`).

    > The source code for examples is hosted in the [lynx-examples](https://github.com/lynx-family/lynx-examples) repository.

2.  **Install**:
    Run `pnpm install` in the root directory to download the package into `node_modules`.

3.  **Generate Assets**:
    The website build process automatically runs the generation script. To run it manually:
    ```bash
    node scripts/lynx-example.js
    ```
    This generates metadata and assets in `docs/public/lynx-examples/`.

## Usage in Documentation

Use the `<Go>` component to embed examples in MDX files.

```tsx
import { Go } from '@lynx';

<Go
  example="css"
  defaultFile="src/class_guide/index.tsx"
  defaultEntryName="class_guide"
  highlight="{16}"
  img="https://lf-lynx.tiktok-cdns.com/obj/lynx-artifacts-oss-sg/lynx-website/assets/doc/class-guide.png"
  entry="src/class_guide"
/>;
```

See [Managing Examples](../../docs/en/help/example.mdx) for full documentation.

## Standalone LynXML Examples

The generator preserves `.lynxml` documents and registers them in
`templateFiles`. Their entry names retain the extension, such as
`counter.lynxml`, so a document can coexist with a `counter` bundle entry.
Duplicate document names use the shortest unique path suffix.

```tsx
<Go
  example="vanilla"
  defaultFile="lynxml/counter.lynxml"
  defaultEntryName="counter.lynxml"
  entry="lynxml"
  defaultTab="web"
/>
```

For a LynXML entry, `file` and `webFile` identify the same original resource:

```json
{
  "name": "counter.lynxml",
  "file": "lynxml/counter.lynxml",
  "webFile": "lynxml/counter.lynxml"
}
```

`Go` passes the `webFile` URL directly to `<lynx-view>`. Lynx for Web owns
format recognition, parsing, style application, and script execution.
The website copies XML unchanged and generates metadata; it does not create
a Web bundle or rewrite the example.

The QR code points to that same document and requires a host with LynXML
loading support. The website's `Go` wrapper highlights `.lynxml` sources as
HTML, including their CSS and JavaScript blocks. The generator remains
synchronous and dependency-free.

### Lynx for Web Requirements

The website installs `@lynx-js/web-core` as an npm alias for
`@lynx-js/web-core-canary@0.28.1-canary-20261209-8f1e112d`.
The counter uses the following runtime capabilities:

| Capability               | Required behavior                                                                                                                                                                                                             | Preview status                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Native lifecycle context | Expose main-thread `lynx.getNative()` with `addEventListener` and `removeEventListener`. Deliver `__DestroyLifetime` on that context before releasing the element tree, while keeping rendering events on `lynx.getEngine()`. | Supported: `getNative()` receives teardown through the Native context. |
| Page-root Flex layout    | Apply the `.page` class directly to the element returned by `__CreatePage()`, including `display: flex` and `flex-direction: column`.                                                                                         | Supported: the counter lays out vertically with `column`.              |

The Web tab uses the original XML URL. Page-root layout is handled by
Lynx for Web without website-side style overrides.

Verify support by passing the original `.lynxml` URL to `<lynx-view>`.
The counter must render vertically with an initial value of 0, increment
on each tap, reset to 0, and remove its event listeners during teardown
without errors. No website-side preprocessing should be needed.
