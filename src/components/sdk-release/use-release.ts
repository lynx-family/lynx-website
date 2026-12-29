import { useLang } from '@rspress/core/runtime';
import release42 from './data/4.2.json';
import { parseSeries, selectSnapshot } from './model';
import type { Locale } from './messages';
import { toReleaseView } from './view-model';

const seriesViews = {
  '4.2': toReleaseView(selectSnapshot(parseSeries(release42))),
};

export type SdkReleaseSectionProps = {
  series: keyof typeof seriesViews;
};

export function useRelease(series: SdkReleaseSectionProps['series']) {
  const lang: Locale = useLang() === 'zh' ? 'zh' : 'en';
  return { view: seriesViews[series], lang };
}
