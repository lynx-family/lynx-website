import classNames from 'classnames';
import type { CSSProperties, ImgHTMLAttributes } from 'react';
import styles from './InlineIcon.module.scss';

type InlineIconStyle = CSSProperties & {
  '--inline-icon-size'?: string;
  '--inline-icon-width'?: string;
  '--inline-icon-margin'?: string;
  '--inline-icon-align'?: CSSProperties['verticalAlign'];
};

/** An image within a sentence. Other native image attributes target the `img`. */
export interface InlineIconProps extends Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  'height' | 'width'
> {
  /** Image source URL */
  src: string;
  /** Alt text for accessibility — required */
  alt: string;
  /**
   * Display height in pixels (default: `24`). Unless `width` is set, the browser
   * scales the width proportionally to preserve the image's aspect ratio.
   */
  size?: number;
  /** Override the display width in pixels. This can change the image's proportions. */
  width?: number;
  /** Horizontal margin in pixels around the icon. Defaults to `4`. */
  margin?: number;
  /** CSS vertical alignment relative to surrounding text; numbers are pixels. Defaults to `'middle'`. */
  verticalAlign?: CSSProperties['verticalAlign'];
  /** Additional classes on the `img`, merged with its default class. */
  className?: string;
  /** Inline styles on the `img`; can override its defaults and explicit size, width, margin, or alignment. */
  style?: CSSProperties;
}

export const InlineIcon = ({
  src,
  alt,
  size,
  width,
  margin,
  verticalAlign,
  className,
  style,
  ...rest
}: InlineIconProps) => {
  const iconStyle: InlineIconStyle = {
    '--inline-icon-size': size === undefined ? undefined : `${size}px`,
    '--inline-icon-width': width === undefined ? undefined : `${width}px`,
    '--inline-icon-margin': margin === undefined ? undefined : `${margin}px`,
    '--inline-icon-align':
      typeof verticalAlign === 'number' ? `${verticalAlign}px` : verticalAlign,
    ...style,
  };
  return (
    <img
      src={src}
      alt={alt}
      className={classNames(styles.icon, className)}
      style={iconStyle}
      {...rest}
    />
  );
};
