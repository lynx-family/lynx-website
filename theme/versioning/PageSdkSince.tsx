import { usePage } from '@rspress/core/runtime';

import {
  SinceIndicator,
  UnreleasedSdkDetails,
  useSdkSince,
} from '@/components/version-info';
import { canRenderPageSince, isPageSinceSource } from '@/lib/versioning';

interface PageSdkSinceProps {
  format?: 'html' | 'markdown';
}

export default function PageSdkSince({ format = 'html' }: PageSdkSinceProps) {
  const { page } = usePage();
  const eligible =
    isPageSinceSource(page.pagePath) && canRenderPageSince(page.pageType);
  const requirement = useSdkSince({
    since: eligible ? page.frontmatter?.since : undefined,
  });
  if (!requirement) return null;

  // Page Markdown has its own output contract, independent of local callouts.
  if (import.meta.env.SSG_MD || format === 'markdown') {
    return (
      <>
        <p>{requirement.label}</p>
        {requirement.unreleased && (
          <UnreleasedSdkDetails notice={requirement.unreleased} />
        )}
      </>
    );
  }
  if (requirement.hidden) return null;

  return (
    <div className="sdk-since sdk-since--page [--sdk-since-icon-color:var(--rp-c-text-1)] [--sdk-since-background:color-mix(in_srgb,var(--rp-c-text-1)_5.5%,var(--rp-c-bg))] [--sdk-since-hover-background:color-mix(in_srgb,var(--rp-c-text-1)_9%,var(--rp-c-bg))]">
      <SinceIndicator {...requirement} variant="page" />
    </div>
  );
}
