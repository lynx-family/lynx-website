import type { ReactNode } from 'react';

import styles from './recordings.module.css';

export function SheetRecordingPreviews({ children }: { children: ReactNode }) {
  return <div className={styles.recordings}>{children}</div>;
}
