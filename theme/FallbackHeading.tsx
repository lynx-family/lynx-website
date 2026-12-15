import { FallbackHeading as BaseHeading } from '@rspress/core/theme-original';
import type { ComponentProps } from 'react';

// A wrapper page can get its H1 from imported content. Rspress 2.2 skips
// empty fallback titles in HTML but otherwise writes a bare "#" in Markdown.
export function FallbackHeading(props: ComponentProps<typeof BaseHeading>) {
  return props.title?.trim() ? <BaseHeading {...props} /> : null;
}
