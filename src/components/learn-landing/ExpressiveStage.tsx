import { useState } from 'react';
import { Link } from '@rspress/core/theme';
import { BorderBeam } from '../home-comps/border-beam';
import { TutorialMedia } from './TutorialMedia';
import type { MediaKind } from './TutorialMedia';
import type { LearnLandingItem, LearnLandingViewProps } from './LearnLanding';
import styles from './ExpressiveStage.module.scss';

/**
 * Option B: every tutorial gets the same stage. Cards share one size and one
 * 4:5 backdrop; the result sits on a common baseline inside a phone or
 * window shell, so mixed form factors read as one set.
 */
function ExpressiveStage({ items, copy }: LearnLandingViewProps) {
  return (
    <div className={styles.page}>
      <div className={styles.glow} aria-hidden />
      <header className={styles.header}>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.subtitle}>{copy.subtitle}</p>
      </header>
      <ol className={styles.rail}>
        {items.map((item, index) => (
          <StageCard key={item.slug} item={item} index={index} copy={copy} />
        ))}
      </ol>
    </div>
  );
}

function StageCard({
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
    <li className={styles.card} data-device={preview.device}>
      <BorderBeam className={styles.beam} duration={5} size={2} />
      <div className={styles.stage}>
        <span className={styles.numeral} aria-hidden>
          {String(index + 1).padStart(2, '0')}
        </span>
        <div
          className={styles.device}
          style={{ aspectRatio: `${preview.width} / ${preview.height}` }}
        >
          <div className={styles.screen}>
            <TutorialMedia
              preview={preview}
              label={item.title}
              onKindChange={setKind}
            />
          </div>
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.chips}>
          <span className={styles.chip}>
            {preview.device === 'phone' ? copy.phone : copy.desktop}
          </span>
          {kind !== 'pending' && (
            <span className={styles.chip} data-kind={kind}>
              {kind === 'live' ? copy.live : copy.recording}
            </span>
          )}
        </div>
        <Link href={item.href} className={styles.name}>
          {item.title}
        </Link>
        <p className={styles.desc}>{item.desc}</p>
        <Link href={item.href} className={styles.cta} aria-hidden tabIndex={-1}>
          {copy.start}
          <span className={styles.arrow} aria-hidden>
            →
          </span>
        </Link>
      </div>
    </li>
  );
}

export { ExpressiveStage };
