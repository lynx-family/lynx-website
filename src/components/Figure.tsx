import classNames from 'classnames';
import type {
  CSSProperties,
  ComponentProps,
  HTMLAttributes,
  ReactNode,
} from 'react';
import styles from './Figure.module.scss';

type CaptionStyle = CSSProperties & {
  '--caption-align'?: CSSProperties['textAlign'];
  '--caption-size'?: string;
};

type CaptionContentProps = {
  /** Visible caption content. */
  children: ReactNode;
  /** Text alignment. Defaults to `'center'`. */
  align?: CSSProperties['textAlign'];
  /** Font size in pixels. Defaults to `14`. */
  size?: number;
  /** Theme text color: secondary by default, or stronger primary text. */
  tone?: 'secondary' | 'primary';
  /** Additional classes on the caption element, merged with its default class. */
  className?: string;
  /** Inline styles on the caption element; can override its defaults and explicit props. */
  style?: CSSProperties;
};

export type CaptionProps = CaptionContentProps &
  (
    | (Omit<HTMLAttributes<HTMLDivElement>, 'children'> & { as?: 'div' })
    | (Omit<HTMLAttributes<HTMLElement>, 'children'> & {
        /** Use as the first or last direct child of a figure. */
        as: 'figcaption';
      })
  );

export const Caption = ({
  as: Tag = 'div',
  children,
  align,
  size,
  tone = 'secondary',
  className,
  style,
  ...rest
}: CaptionProps) => {
  const captionStyle: CaptionStyle = {
    '--caption-align': align,
    '--caption-size': size === undefined ? undefined : `${size}px`,
    ...style,
  };
  return (
    <Tag
      className={classNames(styles.caption, className)}
      data-tone={tone}
      style={captionStyle}
      {...rest}
    >
      {children}
    </Tag>
  );
};

const imageModes = {
  default: undefined,
  compact: styles.compactImage,
  wide: styles.wideImage,
  full: styles.fullImage,
};

export type ImageProps = Omit<
  ComponentProps<'img'>,
  'src' | 'alt' | 'children'
> & {
  /** Image source URL. */
  src: string;
  /** Image description; use an empty string only for a decorative image. */
  alt: string;
  /** Default: native sizing. Compact/wide cap at 500/800px; full fills the column. */
  mode?: keyof typeof imageModes;
  /** Pixel limit overriding the preset's cap; still limited to the container width. */
  maxWidth?: number;
  /** Display height limit. Numbers are pixels; CSS lengths are also accepted. */
  maxHeight?: CSSProperties['maxHeight'];
};

type ImageStyle = CSSProperties & {
  '--figure-image-width'?: string;
  '--figure-image-max-width'?: string;
};

/**
 * A responsive block image. Native width/height attributes retain their HTML
 * meaning, including the aspect ratio reserved before loading.
 * Use mode for display presets, maxWidth for a pixel cap, and maxHeight
 * for a proportional height limit.
 * Native attributes, ref, className, and style all target the img.
 */
export const Image = ({
  className,
  width,
  height,
  mode = 'default',
  maxWidth,
  maxHeight,
  style,
  ...rest
}: ImageProps) => {
  const nativeWidth = Number(width);
  const nativeHeight = Number(height);
  const displayHeight = style?.maxHeight ?? maxHeight;
  // A definite native width prevents CSS's automatic proportional shrinking.
  // Cap that width with the authored height limit while retaining both native
  // attributes, including their aspect-ratio reservation before image loading.
  const heightLimit =
    typeof displayHeight === 'number' ? `${displayHeight}px` : displayHeight;
  const limitedWidth =
    heightLimit &&
    !/^(none|initial|inherit|unset|revert|revert-layer|stretch|fit-content|min-content|max-content)$|%/.test(
      heightLimit,
    ) &&
    nativeWidth > 0 &&
    nativeHeight > 0 &&
    Number.isFinite(nativeWidth) &&
    Number.isFinite(nativeHeight)
      ? `min(${mode === 'full' ? '100%' : `${nativeWidth}px`}, calc(${heightLimit} * ${nativeWidth / nativeHeight}))`
      : undefined;
  const imageStyle: ImageStyle = {
    maxHeight,
    '--figure-image-width': limitedWidth,
    '--figure-image-max-width':
      maxWidth === undefined ? undefined : `${maxWidth}px`,
    ...style,
  };
  return (
    <img
      className={classNames(
        styles.image,
        imageModes[mode],
        limitedWidth && styles.heightLimitedImage,
        className,
      )}
      width={width}
      height={height}
      style={imageStyle}
      {...rest}
    />
  );
};

type FigureImageOptions = Pick<
  ImageProps,
  'src' | 'alt' | 'width' | 'height' | 'mode' | 'maxWidth' | 'maxHeight'
>;

export type FigureProps = Omit<ComponentProps<'figure'>, 'children'> & {
  /** Horizontal alignment of direct images and the caption prop. Defaults to `'center'`. */
  align?: 'start' | 'center' | 'end';
  /** Optional content rendered below the media as a native figcaption. */
  caption?: ReactNode;
} & (
    | (FigureImageOptions & { children?: never })
    | ({ [K in keyof FigureImageOptions]?: never } & { children?: ReactNode })
  );

/** A spaced figure around a single image or authored children. Native figure attributes target the container. */
export const Figure = ({
  src,
  alt,
  width,
  height,
  mode,
  maxWidth,
  maxHeight,
  align,
  caption,
  children,
  className,
  ...rest
}: FigureProps) => (
  <figure
    className={classNames(
      styles.figure,
      align === 'start' && styles.alignStart,
      align === 'end' && styles.alignEnd,
      className,
    )}
    {...rest}
  >
    {src !== undefined ? (
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        mode={mode}
        maxWidth={maxWidth}
        maxHeight={maxHeight}
      />
    ) : (
      children
    )}
    {caption != null && typeof caption !== 'boolean' && caption !== '' && (
      <Caption as="figcaption" align={align}>
        {caption}
      </Caption>
    )}
  </figure>
);
