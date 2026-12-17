import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { getLangPrefix } from '@route-config';
import { useI18n } from '../../hooks/use-i18n';
import { LEARN_TUTORIALS } from '../tutorial-tabs/catalog';
import type { LearnTutorialPreview } from '../tutorial-tabs/catalog';
import { QuietWall } from './QuietWall';
import { ExpressiveStage } from './ExpressiveStage';
import { useDraftVariant, VariantSwitch } from './VariantSwitch';

interface LearnLandingItem {
  slug: string;
  href: string;
  title: string;
  desc: string;
  preview: LearnTutorialPreview;
}

interface LearnLandingCopy {
  title: string;
  subtitle: string;
  start: string;
  live: string;
  recording: string;
  phone: string;
  desktop: string;
}

interface LearnLandingViewProps {
  items: LearnLandingItem[];
  copy: LearnLandingCopy;
}

function useLearnLanding(): LearnLandingViewProps {
  const t = useI18n();
  const langPrefix = getLangPrefix(useLang());
  return {
    items: LEARN_TUTORIALS.map((tutorial) => ({
      slug: tutorial.slug,
      href: withBase(`${langPrefix}${tutorial.path}`),
      title: t(tutorial.labelKey),
      desc: t(tutorial.descKey),
      preview: tutorial.preview,
    })),
    copy: {
      title: t('learn.landing.title'),
      subtitle: t('learn.landing.subtitle'),
      start: t('learn.landing.start'),
      live: t('learn.landing.live'),
      recording: t('learn.landing.recording'),
      phone: t('learn.landing.phone'),
      desktop: t('learn.landing.desktop'),
    },
  };
}

/** The Learn section's landing page: one tile per tutorial in the catalog. */
function LearnLanding() {
  const data = useLearnLanding();
  const [variant, setVariant] = useDraftVariant();

  if (import.meta.env.SSG_MD) {
    return (
      <>
        <h1>{data.copy.title}</h1>
        <p>{data.copy.subtitle}</p>
        <ul>
          {data.items.map((item) => (
            <li key={item.slug}>
              <Link href={item.href}>{item.title}</Link>: {item.desc}
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      {variant === 'quiet' ? (
        <QuietWall {...data} />
      ) : (
        <ExpressiveStage {...data} />
      )}
      <VariantSwitch value={variant} onChange={setVariant} />
    </>
  );
}

export { LearnLanding };
export type { LearnLandingItem, LearnLandingCopy, LearnLandingViewProps };
