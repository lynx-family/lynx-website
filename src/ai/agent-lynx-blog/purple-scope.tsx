// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import type { ReactNode } from 'react';
import styles from './theme.module.less';

export interface BlogPurpleScopeProps {
  children: ReactNode;
}

export function BlogPurpleScope({ children }: BlogPurpleScopeProps) {
  const markdown = (import.meta as ImportMeta & { env: { SSG_MD?: boolean } })
    .env.SSG_MD;
  if (markdown) {
    return <>{children}</>;
  }
  return <div className={styles.purpleScope}>{children}</div>;
}
