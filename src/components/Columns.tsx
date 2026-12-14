import classNames from 'classnames';
import { Children } from 'react';
import type { CSSProperties, HTMLAttributes } from 'react';
import styles from './Columns.module.scss';

type ColumnsProps = HTMLAttributes<HTMLDivElement> & {
  /** Labels in the same order as the rendered direct children. */
  titles?: string[];
  /** CSS gap between columns and wrapped rows; numbers are pixels. Defaults to `'1rem'`. */
  gap?: CSSProperties['gap'];
  /**
   * Preferred width per column before wrapping: pixel number, CSS length, or percentage.
   * Defaults to `'20rem'`. Columns share remaining space and can shrink below this
   * value when the container is narrower; this is not a hard CSS minimum width.
   * CSS sizing keywords such as `'auto'` or `'min-content'` are not supported here.
   */
  minWidth?: CSSProperties['minWidth'];
  /** Additional classes on the outer `div`, merged with its default class. */
  className?: string;
  /**
   * Inline styles on the outer `div`, overriding its defaults.
   * `style.minWidth` sizes the container; use the `minWidth` prop for each column.
   */
  style?: CSSProperties;
};

type ColumnsStyle = CSSProperties & {
  '--columns-gap'?: string;
  '--columns-min-width'?: string;
};

function Columns({
  children,
  titles = [],
  gap,
  minWidth,
  className,
  style,
  ...rest
}: ColumnsProps) {
  const columnsStyle: ColumnsStyle = {
    '--columns-gap': typeof gap === 'number' ? `${gap}px` : gap,
    '--columns-min-width':
      typeof minWidth === 'number' ? `${minWidth}px` : minWidth,
    ...style,
  };
  return (
    <div
      className={classNames(styles.columns, className)}
      style={columnsStyle}
      {...rest}
    >
      {Children.map(Children.toArray(children), (child, index) => (
        <Column title={titles[index]}>{child}</Column>
      ))}
    </div>
  );
}

/** A single column. Native attributes, `className`, and `style` target its `div`. */
interface ColumnProps extends HTMLAttributes<HTMLDivElement> {
  /** Optional centered, bold label above the column content. */
  title?: string;
}

function Column({ title, children, className, ...rest }: ColumnProps) {
  return (
    <div className={classNames(styles.column, className)} {...rest}>
      {title && <div className={styles.title}>{title}</div>}
      {children}
    </div>
  );
}

export { Columns, Column };
export type { ColumnsProps, ColumnProps };
