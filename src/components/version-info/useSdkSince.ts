import { useSite } from '@rspress/core/runtime';

import { useI18n } from '../../hooks/use-i18n';
import {
  resolveSdkSince,
  shouldHideSdkSince,
  type SdkVersioning,
} from '../../lib/versioning';

export interface UnreleasedSdkNotice {
  heading: string;
  message: string;
  linkLabel: string;
  tooltip: string;
}

/** Share version facts and copy, leaving HTML and Markdown to each consumer. */
export function useSdkSince(since: unknown) {
  const t = useI18n();
  const { site } = useSite();
  if (since === undefined) return null;
  const { sdkVersioning } = site.themeConfig as {
    sdkVersioning?: SdkVersioning;
  };
  const latestStable = sdkVersioning?.latestStable;
  if (latestStable === undefined) {
    throw new Error(
      'SDK notices require pluginSdkSince in the site’s Rspress config.',
    );
  }
  const resolvedSince = resolveSdkSince(since, latestStable);
  if (!resolvedSince) return null;
  const showReleaseStatus =
    sdkVersioning?.showReleaseStatus !== false && resolvedSince.isAheadOfStable;

  return {
    label: t('sdk.since.released', { sdkVersion: resolvedSince.since }),
    hidden: shouldHideSdkSince(resolvedSince.since, sdkVersioning?.baseline),
    unreleased: showReleaseStatus
      ? {
          heading: t('sdk.since.ahead'),
          message: t('sdk.since.description', {
            sdkVersion: resolvedSince.since,
            latestStable,
          }),
          linkLabel: t('sdk.since.releases'),
          tooltip: t('sdk.since.tooltip'),
        }
      : null,
  };
}
