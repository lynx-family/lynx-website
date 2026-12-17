import type { CSSProperties } from 'react';
import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { getLangPrefix } from '@route-config';
import { cn } from '@/lib/utils';
import { useI18n } from '../../hooks/use-i18n';
import { LEARN_TUTORIALS } from './catalog';
import type { LearnTutorialPreview } from './catalog';
import { TutorialMedia } from './TutorialMedia';
import styles from './TutorialShowcase.module.scss';

interface ShowcaseItem {
  slug: string;
  href: string;
  name: string;
  desc: string;
  preview: LearnTutorialPreview;
}

interface TutorialShowcaseProps {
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
  return { items, start: t('learn.showcase.start') };
}

/**
 * Every tutorial in the catalog, each showing what it builds: a live render
 * when the example ships a web bundle, otherwise its recording. Phone
 * results share one row and desktop results follow at that row's width, over
 * one shared texture.
 */
function TutorialShowcase({ className }: TutorialShowcaseProps) {
  const { items, start } = useShowcase();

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

  const entry = (item: ShowcaseItem) => (
    <ShowcaseEntry key={item.slug} item={item} start={start} />
  );
  const phones = items.filter((item) => item.preview.device === 'phone');
  const wides = items.filter((item) => item.preview.device !== 'phone');

  return (
    <div className={cn(styles.root, className)}>
      {phones.length > 0 && (
        <ul className={styles.phones}>{phones.map(entry)}</ul>
      )}
      {wides.length > 0 && <ul className={styles.wides}>{wides.map(entry)}</ul>}
    </div>
  );
}

function ShowcaseEntry({ item, start }: { item: ShowcaseItem; start: string }) {
  const { preview } = item;
  return (
    <li className={styles.item} data-device={preview.device}>
      <div className={styles.stage}>
        <div
          className={styles.frame}
          style={
            preview.device === 'phone'
              ? undefined
              : ({
                  aspectRatio: `${preview.width} / ${preview.height}`,
                } as CSSProperties)
          }
        >
          <div className={styles.screen}>
            <TutorialMedia preview={preview} label={item.name} />
          </div>
        </div>
      </div>
      <div className={styles.body}>
        <h3 className={styles.name}>{item.name}</h3>
        <p className={styles.desc}>{item.desc}</p>
        <Link href={item.href} className={styles.link}>
          {start} →
        </Link>
      </div>
    </li>
  );
}

export { TutorialShowcase };
export type { TutorialShowcaseProps };
