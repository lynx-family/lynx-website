// TEMPORARY: design-review scaffolding for comparing Learn landing layouts.
// Remove this file, its styles, and the switch in LearnLanding once a layout
// is chosen. `?variant=quiet` or `?variant=expressive` selects a layout.
import { useCallback, useEffect, useState } from 'react';
import styles from './VariantSwitch.module.scss';

type DraftVariant = 'quiet' | 'expressive';

const VARIANTS: Array<{ id: DraftVariant; label: string }> = [
  { id: 'quiet', label: 'A · Quiet' },
  { id: 'expressive', label: 'B · Expressive' },
];
const DEFAULT_VARIANT: DraftVariant = 'expressive';

function readVariant(): DraftVariant {
  const value = new URLSearchParams(window.location.search).get('variant');
  return VARIANTS.some((v) => v.id === value)
    ? (value as DraftVariant)
    : DEFAULT_VARIANT;
}

function useDraftVariant() {
  const [variant, setVariantState] = useState<DraftVariant>(DEFAULT_VARIANT);
  useEffect(() => {
    setVariantState(readVariant());
  }, []);
  const setVariant = useCallback((next: DraftVariant) => {
    const url = new URL(window.location.href);
    url.searchParams.set('variant', next);
    window.history.replaceState(window.history.state, '', url);
    setVariantState(next);
  }, []);
  return [variant, setVariant] as const;
}

function VariantSwitch({
  value,
  onChange,
}: {
  value: DraftVariant;
  onChange: (next: DraftVariant) => void;
}) {
  return (
    <div
      className={styles.switch}
      role="group"
      aria-label="Draft layout (temporary)"
    >
      <span className={styles.tag}>Draft</span>
      {VARIANTS.map((v) => (
        <button
          key={v.id}
          type="button"
          className={styles.option}
          aria-pressed={v.id === value}
          onClick={() => onChange(v.id)}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}

export { useDraftVariant, VariantSwitch };
export type { DraftVariant };
