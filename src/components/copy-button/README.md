# Copy button

`CopyButton` is a public documentation control exported by `@lynx`. It owns
clipboard interaction so MDX only supplies text and an optional content name:

```mdx
import { CopyButton } from '@lynx';

<CopyButton
  text="file://example?url=https://example.com/record.json"
  contentName="Recorder URL"
/>
```

`text` is copied verbatim. `contentName` describes the content without the
copy action. The component supplies the English/Chinese action for the current
Rspress language: `contentName="JSON"` produces `Copy JSON` / `复制 JSON`.
Code names and other proper names can be shared between languages without
adding translations. The name is trimmed; omitted or blank names produce
`Copy` / `复制`. It does not change the copied text.

`label` overrides the full idle text, including `contentName`. `copiedLabel`
and `errorLabel` override the success and failure text. Their defaults remain
`Copied` / `已复制` and `Copy failed` / `复制失败`, independent of the content
name. The visible text, `aria-label`, and `title` use the same effective label
in each state.

Defaults use the shared `useI18n()` hook and the root `i18n.json` keys
`copy-button.copy`, `copy-button.copy-content`, `copy-button.copied`, and
`copy-button.error`. The named action uses Rspress's `{{name}}` interpolation
so each language controls the full phrase. These keys are part of
`SiteI18nText` and travel through the downstream OSS i18n merge. Per-instance
label props take precedence over the translated defaults.

The button uses Rspress's public `copyToClipboard` helper, including its
Clipboard API and legacy fallback, and the theme's copy/success icons. Only
a successful copy shows the check mark. Success or failure appears at the
control for two seconds; another click keeps the previous result visible while
copying, then restarts feedback from the new result. Each icon and label form
a centered pair; all states share a fixed layout footprint. A live region
announces the result.
Keyboard focus stays on the button, including when `text` changes. Changing
`text` resets feedback and clears the timer; results from earlier writes are
ignored. Pending writes cannot overlap, and unmounting also discards pending
feedback and clears the timer.

`disabled` prevents copying. `className` and `style` target the native button.
This control does not accept click/copy callbacks or arbitrary child controls.
Styles are scoped, use the host theme's tokens, and introduce no animation.
In Markdown SSG, the component renders the copyable text as inline code so
the value remains available without a browser.

Downstream `@lynx` wrappers must forward the new `CopyButton` and
`CopyButtonProps` exports before consuming migrated documents.
