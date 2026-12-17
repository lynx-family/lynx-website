import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { getLangPrefix } from '@route-config';
import { cn } from '@/lib/utils';
import { useI18n } from '../../hooks/use-i18n';
import { LEARN_TUTORIALS } from './catalog';
import type { LearnTutorialPreview } from './catalog';
import { TutorialMedia } from './TutorialMedia';
import type { MediaKind } from './TutorialMedia';
import styles from './TutorialShowcase.module.scss';

interface ShowcaseItem {
  slug: string;
  href: string;
  name: string;
  desc: string;
  preview: LearnTutorialPreview;
}

interface ShowcaseCopy {
  start: string;
  current: string;
  interactive: string;
  recording: string;
  phone: string;
  desktop: string;
}

interface TutorialShowcaseProps {
  /**
   * `section` is the full-size showcase for a page section, such as the
   * home page's tutorials. `menu` is the compact form the tutorial switcher
   * opens.
   */
  variant?: 'section' | 'menu';
  /** Slug of the tutorial being read; it is marked instead of linked. */
  current?: string;
  className?: string;
}

function useShowcase() {
  const t = useI18n();
  const langPrefix = getLangPrefix(useLang());
  const items: ShowcaseItem[] = LEARN_TUTORIALS.map((tutorial) => ({
    slug: tutorial.slug,
    href: withBase(`${langPrefix}${tutorial.path}`),
    name: t(tutorial.nameKey),
    desc: t(tutorial.descKey),
    preview: tutorial.preview,
  }));
  const copy: ShowcaseCopy = {
    start: t('learn.showcase.start'),
    current: t('learn.switcher.current'),
    interactive: t('learn.showcase.interactive'),
    recording: t('learn.showcase.recording'),
    phone: t('learn.showcase.phone'),
    desktop: t('learn.showcase.desktop'),
  };
  return { items, copy };
}

/**
 * Every tutorial in the catalog, each showing what it builds: a live render
 * when the example ships a web bundle, otherwise its recording. Phone
 * results pair up in two columns and desktop results take a full row, over
 * one shared texture rather than a card per tutorial.
 */
function TutorialShowcase({
  variant = 'section',
  current,
  className,
}: TutorialShowcaseProps) {
  const { items, copy } = useShowcase();

  if (import.meta.env.SSG_MD) {
    return (
      <ul>
        {items.map((item) => (
          <li key={item.slug}>
            <Link href={item.href}>{item.name}</Link>: {item.desc}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className={cn(styles.root, className)} data-variant={variant}>
      <ul className={styles.grid}>
        {items.map((item) => (
          <ShowcaseEntry
            key={item.slug}
            item={item}
            copy={copy}
            variant={variant}
            isCurrent={item.slug === current}
          />
        ))}
      </ul>
    </div>
  );
}

function ShowcaseEntry({
  item,
  copy,
  variant,
  isCurrent,
}: {
  item: ShowcaseItem;
  copy: ShowcaseCopy;
  variant: 'section' | 'menu';
  isCurrent: boolean;
}) {
  const [kind, setKind] = useState<MediaKind>('pending');
  const { preview } = item;
  const Name = variant === 'section' ? 'h3' : 'div';
  return (
    <li
      className={styles.item}
      data-device={preview.device}
      data-current={isCurrent || undefined}
    >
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
            label={item.name}
            onKindChange={setKind}
          />
        </div>
      </div>
      <div className={styles.text}>
        <div className={styles.meta}>
          <span>{preview.device === 'phone' ? copy.phone : copy.desktop}</span>
          {kind !== 'pending' && (
            <span className={styles.kind} data-kind={kind}>
              {kind === 'live' ? copy.interactive : copy.recording}
            </span>
          )}
        </div>
        <Name className={styles.name}>
          {isCurrent ? (
            <span aria-current="page">{item.name}</span>
          ) : (
            // Stretched over the whole entry, so the device is a target too.
            <Link href={item.href} className={styles.link}>
              {item.name}
            </Link>
          )}
        </Name>
        <p className={styles.desc}>{item.desc}</p>
        <span className={styles.cta} aria-hidden>
          {isCurrent ? (
            copy.current
          ) : (
            <>
              {copy.start}
              <span className={styles.arrow}>→</span>
            </>
          )}
        </span>
      </div>
    </li>
  );
}

export { TutorialShowcase };
export type { TutorialShowcaseProps };
