import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '../../hooks/use-i18n';
import { LEARN_TUTORIALS } from './catalog';
import { TutorialShowcase } from './TutorialShowcase';
import styles from './TutorialSwitcher.module.scss';

interface TutorialSwitcherProps {
  /** Slug of the tutorial being read. */
  active: string;
  className?: string;
}

function DeviceIcon({ device }: { device: 'phone' | 'desktop' }) {
  return device === 'phone' ? (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8.5 20.5h7M12 17v3.5" />
    </svg>
  );
}

/**
 * The tutorial picker at the top of each tutorial: a bar naming the tutorial
 * being read that opens the tutorial showcase below it. The showcase mounts on
 * first open, so a reader who never opens it loads none of its previews.
 */
function TutorialSwitcher({ active, className }: TutorialSwitcherProps) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const current =
    LEARN_TUTORIALS.find((tutorial) => tutorial.slug === active) ??
    LEARN_TUTORIALS[0];

  // Close on Escape, returning focus to the bar, and on a click elsewhere.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={cn(styles.switcher, className)}
      data-open={open || undefined}
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpened(true);
          setOpen((value) => !value);
        }}
      >
        <span className={styles.icon}>
          <DeviceIcon device={current.preview.device} />
        </span>
        <span className={styles.label}>
          <span className={styles.eyebrow}>{t('learn.switcher.label')}</span>
          <span className={styles.current}>{t(current.nameKey)}</span>
        </span>
        <span className={styles.browse}>
          <span className={styles.browseText}>
            {t('learn.switcher.browse')}
          </span>
          <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden>
            <path d="M4 6l4 4 4-4" />
          </svg>
        </span>
      </button>
      <div id={panelId} className={styles.panel} inert={!open}>
        <div className={styles.panelInner}>
          {opened && (
            <div className={styles.panelBody}>
              <TutorialShowcase variant="menu" current={current.slug} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export { TutorialSwitcher };
export type { TutorialSwitcherProps };
