import { usePage } from '@rspress/core/runtime';

import {
  SinceIndicator,
  UnreleasedSdkDetails,
  useSdkSince,
} from '@/components/version-info';
import { canRenderPageSince, isPageSinceSource } from '@/lib/versioning';

export default function PageSdkSince() {
  const { page } = usePage();
  const eligible =
    isPageSinceSource(page.pagePath) && canRenderPageSince(page.pageType);
  const requirement = useSdkSince(
    eligible ? page.frontmatter?.since : undefined,
  );
  if (!requirement) return null;

  // Page Markdown has its own output contract, independent of local callouts.
  if (import.meta.env.SSG_MD) {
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
    <div className="sdk-since sdk-since--page">
      <SinceIndicator {...requirement} variant="page" />
    </div>
  );
}
