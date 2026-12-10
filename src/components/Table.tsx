import { getCustomMDXComponent } from '@rspress/core/theme';
import classNames from 'classnames';
import type { ComponentProps } from 'react';
import styles from './Table.module.scss';

// Share the theme's native table styling and horizontal scroll container.
const { table: ThemeTable } = getCustomMDXComponent();
/** Native table props. `className`, `style`, and `ref` target the inner `table`, not its scroll container. */
type TableProps = ComponentProps<typeof ThemeTable> & {
  /** Highlight body rows on hover. Defaults to true. */
  rowHover?: boolean;
};

function Table({ className, rowHover = true, ...props }: TableProps) {
  return (
    <ThemeTable
      {...props}
      className={classNames(
        styles.table,
        !rowHover && styles.noRowHover,
        className,
      )}
    />
  );
}

export { Table };
export type { TableProps };
