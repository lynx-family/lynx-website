import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import styles from './SdkRelease.module.scss';

export function ReleaseSection({ children }: { children: ReactNode }) {
  return <div className={`${styles.content} rp-not-doc`}>{children}</div>;
}

export function ReleaseCaption({ children }: { children: ReactNode }) {
  return <p className={styles.caption}>{children}</p>;
}

export function FilterButtons<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  if (import.meta.env.SSG_MD) return null;
  return (
    <div className={styles.filters} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  if (import.meta.env.SSG_MD) return null;
  return (
    <div className={styles.search}>
      <Search aria-hidden="true" size={17} strokeWidth={1.5} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
