import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { getLangPrefix } from '@route-config';
import { cn } from '@/lib/utils';
import { useI18n } from '../../hooks/use-i18n';
import { LEARN_TUTORIALS } from './catalog';
import styles from './TutorialSwitcher.module.scss';

interface TutorialSwitcherProps {
  /** Slug of the tutorial being read. */
  active: string;
  className?: string;
}

/**
 * The tutorial picker above each tutorial's title: a breadcrumb naming the
 * tutorial being read that drops down a list of every tutorial by name. Names
 * only, so the list stays short to scan however many tutorials there are.
 */
function TutorialSwitcher({ active, className }: TutorialSwitcherProps) {
  const t = useI18n();
  const langPrefix = getLangPrefix(useLang());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const menuId = useId();
  const current =
    LEARN_TUTORIALS.find((tutorial) => tutorial.slug === active) ??
    LEARN_TUTORIALS[0];

  // Close on Escape, returning focus to the trigger, and on a click elsewhere.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    // Only real input counts: `<Go>` previews play scripted gestures with
    // synthetic pointer events, which would otherwise close the menu.
    const onPointer = (event: PointerEvent) => {
      if (!event.isTrusted) return;
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const links = () => Array.from(listRef.current?.querySelectorAll('a') ?? []);

  // Opening by keyboard moves focus into the list, onto the current tutorial.
  const openFromKeyboard = (event: ReactKeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setOpen(true);
    requestAnimationFrame(() => {
      const items = links();
      const here = items.find((item) => item.hasAttribute('aria-current'));
      (here ?? items[0])?.focus();
    });
  };

  // Arrow keys move between tutorials; Tab leaves the list and closes it.
  const onListKey = (event: ReactKeyboardEvent) => {
    const items = links();
    const index = items.indexOf(document.activeElement as HTMLAnchorElement);
    const step: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in step) {
      event.preventDefault();
      const next = (index + step[event.key] + items.length) % items.length;
      items[next]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={cn(styles.switcher, className)}
      data-open={open || undefined}
    >
      <span className={styles.section}>{t('nav.learn')}</span>
      <span className={styles.separator} aria-hidden>
        /
      </span>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${t(current.nameKey)}, ${t('learn.switcher.label')}`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={openFromKeyboard}
      >
        {t(current.nameKey)}
        <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      <div id={menuId} className={styles.menu} hidden={!open}>
        <ul ref={listRef} className={styles.list} onKeyDown={onListKey}>
          {LEARN_TUTORIALS.map((tutorial) => {
            const isCurrent = tutorial.slug === current.slug;
            return (
              <li key={tutorial.slug}>
                <Link
                  href={withBase(`${langPrefix}${tutorial.path}`)}
                  className={styles.option}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  <span className={styles.name}>{t(tutorial.nameKey)}</span>
                  {isCurrent && (
                    <svg
                      className={styles.check}
                      viewBox="0 0 16 16"
                      aria-hidden
                    >
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export { TutorialSwitcher };
export type { TutorialSwitcherProps };
