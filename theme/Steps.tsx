import { Steps as OriginalSteps } from '@rspress/core/theme-original';
import type { ComponentProps } from 'react';

import { MarkdownSteps } from './steps/MarkdownSteps';

export function Steps(props: ComponentProps<typeof OriginalSteps>) {
  if (import.meta.env.SSG_MD) {
    return <MarkdownSteps {...props} />;
  }
  return <OriginalSteps {...props} />;
}
