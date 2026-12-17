import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from '@rspress/core/theme';
import { TutorialMedia } from './TutorialMedia';
import type { MediaKind } from './TutorialMedia';
import type { LearnLandingItem, LearnLandingViewProps } from './LearnLanding';
import styles from './QuietWall.module.scss';

// A row holds at most this many results. Wider rows would shrink every render
// below a readable size; more tutorials start another row instead.
const MAX_PER_ROW = 3;

type CSSVars = CSSProperties & Record<`--${string}`, string | number>;

function chunk<T>(list: T[], size: number) {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += size)
    rows.push(list.slice(i, i + size));
  return rows;
}

const ratioOf = (item: LearnLandingItem) =>
  item.preview.width / item.preview.height;

/**
 * Option A: the renders are the page. Each row is justified so its results
 * share one height and together fill the width; a phone and a desktop window
 * keep their real proportions instead of being boxed into one card shape.
 */
function QuietWall({ items, copy }: LearnLandingViewProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.subtitle}>{copy.subtitle}</p>
      </header>
      {chunk(items, MAX_PER_ROW).map((row, rowIndex) => (
        <ol
          key={row[0].slug}
          className={styles.row}
          start={rowIndex * MAX_PER_ROW + 1}
          style={
            {
              '--ratio-sum': row.reduce((sum, item) => sum + ratioOf(item), 0),
              '--count': row.length,
            } as CSSVars
          }
        >
          {row.map((item, index) => (
            <QuietTile
              key={item.slug}
              item={item}
              index={rowIndex * MAX_PER_ROW + index}
              copy={copy}
            />
          ))}
        </ol>
      ))}
    </div>
  );
}

function QuietTile({
  item,
  index,
  copy,
}: {
  item: LearnLandingItem;
  index: number;
  copy: LearnLandingViewProps['copy'];
}) {
  const [kind, setKind] = useState<MediaKind>('pending');
  const { preview } = item;
  return (
    <li
      className={styles.tile}
      data-device={preview.device}
      style={{ '--ratio': ratioOf(item) } as CSSVars}
    >
      <div
        className={styles.frame}
        style={{ aspectRatio: `${preview.width} / ${preview.height}` }}
      >
        <TutorialMedia
          preview={preview}
          label={item.title}
          onKindChange={setKind}
        />
        {kind !== 'pending' && (
          <span className={styles.kind} data-kind={kind}>
            {kind === 'live' ? copy.live : copy.recording}
          </span>
        )}
      </div>
      <div className={styles.caption}>
        <span className={styles.index}>
          {String(index + 1).padStart(2, '0')}
        </span>
        <Link href={item.href} className={styles.name}>
          {item.title}
        </Link>
        <p className={styles.desc}>{item.desc}</p>
        <Link href={item.href} className={styles.cta} aria-hidden tabIndex={-1}>
          {copy.start} <span aria-hidden>→</span>
        </Link>
      </div>
    </li>
  );
}

export { QuietWall };
