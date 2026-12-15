import {
  copyToClipboard,
  IconCopy,
  IconSuccess,
  SvgWrapper,
} from '@rspress/core/theme';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { useI18n } from '../../hooks/use-i18n';
import styles from './index.module.scss';

export interface CopyButtonProps {
  /** Plain text to copy, including URLs or custom application schemes. */
  text: string;
  /** Content name, such as "JSON". Adds "Copy " / "复制 " automatically. */
  contentName?: string;
  /** Full button text override. Defaults to localized "Copy [contentName]". */
  label?: string;
  /** Success text. Defaults to "Copied" / "已复制". */
  copiedLabel?: string;
  /** Failure text. Defaults to "Copy failed" / "复制失败". */
  errorLabel?: string;
  /** Temporarily prevents copying, for example while the text is being generated. */
  disabled?: boolean;
  /** Applied to the button, not the status announcement. */
  className?: string;
  /** Applied to the button, not the status announcement. */
  style?: CSSProperties;
}

/** Copies text with feedback at the control, without a toast or MDX callback. */
export function CopyButton(props: CopyButtonProps) {
  if (import.meta.env.SSG_MD) {
    return <code>{props.text}</code>;
  }
  return <CopyButtonView {...props} />;
}

function CopyButtonView({
  text,
  contentName,
  label,
  copiedLabel,
  errorLabel,
  disabled = false,
  className,
  style,
}: CopyButtonProps) {
  const t = useI18n();
  const name = contentName?.trim();
  const copyText =
    label ??
    (name ? t('copy-button.copy-content', { name }) : t('copy-button.copy'));
  const successText = copiedLabel ?? t('copy-button.copied');
  const failureText = errorLabel ?? t('copy-button.error');
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  const copying = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    // Reset feedback without replacing the focused native button.
    setStatus('idle');
    return () => {
      mounted.current = false;
      generation.current += 1;
      clearTimeout(timer.current);
    };
  }, [text]);

  async function handleCopy() {
    if (disabled || copying.current) return;
    copying.current = true;
    const copyGeneration = generation.current;
    clearTimeout(timer.current);
    // Keep the previous result visible until this clipboard write completes.

    let copied = false;
    try {
      copied = await copyToClipboard(text);
    } catch {
      // A failed clipboard write must never display a successful check mark.
    } finally {
      copying.current = false;
    }
    if (!mounted.current || copyGeneration !== generation.current) return;

    setStatus(copied ? 'copied' : 'error');
    timer.current = setTimeout(() => {
      setStatus('idle');
    }, 2000);
  }

  const currentLabel =
    status === 'copied'
      ? successText
      : status === 'error'
        ? failureText
        : copyText;

  return (
    <span className={styles.container}>
      <button
        type="button"
        className={[styles.button, className].filter(Boolean).join(' ')}
        style={style}
        disabled={disabled}
        data-status={status}
        aria-label={currentLabel}
        title={currentLabel}
        onClick={handleCopy}
      >
        <span className={styles.states} aria-hidden="true">
          {[
            { state: 'idle', label: copyText, icon: IconCopy },
            { state: 'copied', label: successText, icon: IconSuccess },
            { state: 'error', label: failureText, icon: IconCopy },
          ].map(({ state, label, icon }) => (
            <span key={state} data-visible={status === state}>
              <span className={styles.icon}>
                <SvgWrapper icon={icon} />
              </span>
              <span>{label}</span>
            </span>
          ))}
        </span>
      </button>
      <span className={styles.announcement} role="status" aria-atomic="true">
        {status === 'idle' ? '' : currentLabel}
      </span>
    </span>
  );
}
