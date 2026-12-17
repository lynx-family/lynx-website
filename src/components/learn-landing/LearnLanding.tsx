import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { getLangPrefix } from '@route-config';
import { useI18n } from '../../hooks/use-i18n';
import { BorderBeam } from '../home-comps/border-beam';
import { LEARN_TUTORIALS } from '../tutorial-tabs/catalog';
import type { LearnTutorialPreview } from '../tutorial-tabs/catalog';
import { TutorialMedia } from './TutorialMedia';
import type { MediaKind } from './TutorialMedia';
import styles from './LearnLanding.module.scss';

interface LearnLandingItem {
  slug: string;
  href: string;
  title: string;
  desc: string;
  preview: LearnTutorialPreview;
}

type Copy = Record<
  | 'title'
  | 'subtitle'
  | 'start'
  | 'interactive'
  | 'recording'
  | 'phone'
  | 'desktop',
  string
>;

/**
 * Consecutive phone tutorials share a two-column waterfall. A desktop
 * tutorial, or a phone tutorial left without a partner, gets a full-width
 * card with its result beside the text, so wide results keep their size.
 */
type Block =
  | { type: 'waterfall'; columns: [LearnLandingItem[], LearnLandingItem[]] }
  | { type: 'wide'; item: LearnLandingItem };

function toBlocks(items: LearnLandingItem[]): Block[] {
  const blocks: Block[] = [];
  let phones: LearnLandingItem[] = [];
  const flush = () => {
    if (phones.length === 1) {
      blocks.push({ type: 'wide', item: phones[0] });
    } else if (phones.length > 1) {
      blocks.push({
        type: 'waterfall',
        columns: [
          phones.filter((_, i) => i % 2 === 0),
          phones.filter((_, i) => i % 2 === 1),
        ],
      });
    }
    phones = [];
  };
  for (const item of items) {
    if (item.preview.device === 'phone') {
      phones.push(item);
    } else {
      flush();
      blocks.push({ type: 'wide', item });
    }
  }
  flush();
  return blocks;
}

function useLearnLanding() {
  const t = useI18n();
  const langPrefix = getLangPrefix(useLang());
  const items: LearnLandingItem[] = LEARN_TUTORIALS.map((tutorial) => ({
    slug: tutorial.slug,
    href: withBase(`${langPrefix}${tutorial.path}`),
    title: t(tutorial.labelKey),
    desc: t(tutorial.descKey),
    preview: tutorial.preview,
  }));
  const copy: Copy = {
    title: t('learn.landing.title'),
    subtitle: t('learn.landing.subtitle'),
    start: t('learn.landing.start'),
    interactive: t('learn.landing.interactive'),
    recording: t('learn.landing.recording'),
    phone: t('learn.landing.phone'),
    desktop: t('learn.landing.desktop'),
  };
  return { items, copy };
}

/** The Learn section's landing page: one card per tutorial in the catalog. */
function LearnLanding() {
  const { items, copy } = useLearnLanding();

  if (import.meta.env.SSG_MD) {
    return (
      <>
        <h1>{copy.title}</h1>
        <p>{copy.subtitle}</p>
        <ul>
          {items.map((item) => (
            <li key={item.slug}>
              <Link href={item.href}>{item.title}</Link>: {item.desc}
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.glow} aria-hidden />
      <header className={styles.header}>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.subtitle}>{copy.subtitle}</p>
      </header>
      <div className={styles.blocks}>
        {toBlocks(items).map((block) =>
          block.type === 'wide' ? (
            <TutorialCard
              key={block.item.slug}
              item={block.item}
              copy={copy}
              wide
            />
          ) : (
            <div key={block.columns[0][0].slug} className={styles.waterfall}>
              {block.columns.map((column) => (
                <div key={column[0].slug} className={styles.column}>
                  {column.map((item) => (
                    <TutorialCard key={item.slug} item={item} copy={copy} />
                  ))}
                </div>
              ))}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function TutorialCard({
  item,
  copy,
  wide = false,
}: {
  item: LearnLandingItem;
  copy: Copy;
  wide?: boolean;
}) {
  const [kind, setKind] = useState<MediaKind>('pending');
  const { preview } = item;
  return (
    <article
      className={styles.card}
      data-device={preview.device}
      data-wide={wide || undefined}
    >
      <BorderBeam className={styles.beam} duration={5} size={2} />
      <div className={styles.stage}>
        <div
          className={styles.screen}
          style={
            {
              aspectRatio: `${preview.width} / ${preview.height}`,
            } as CSSProperties
          }
        >
          <TutorialMedia
            preview={preview}
            label={item.title}
            onKindChange={setKind}
          />
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.chips}>
          <span className={styles.chip}>
            {preview.device === 'phone' ? copy.phone : copy.desktop}
          </span>
          {kind !== 'pending' && (
            <span className={styles.chip} data-kind={kind}>
              {kind === 'live' ? copy.interactive : copy.recording}
            </span>
          )}
        </div>
        <h2 className={styles.name}>
          <Link href={item.href}>{item.title}</Link>
        </h2>
        <p className={styles.desc}>{item.desc}</p>
        <Link href={item.href} className={styles.cta} aria-hidden tabIndex={-1}>
          {copy.start}
          <span className={styles.arrow} aria-hidden>
            →
          </span>
        </Link>
      </div>
    </article>
  );
}

export { LearnLanding };
