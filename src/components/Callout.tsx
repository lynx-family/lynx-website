import type { ReactNode } from 'react';

import {
  Callout as CalloutBase,
  type CalloutProps,
} from '@rspress/core/theme-original';

// Upstream types CalloutProps.title as `string`, but the callout renders the
// title directly as a child, so MDX may pass element titles (e.g.
// <Details title={<span>...</span>}>). Widen the accepted title here. The
// upstream boundary is cast because its declaration is narrower than the
// rendered behavior.
type CalloutBaseProps = Omit<CalloutProps, 'title'> & { title?: ReactNode };
type CalloutPropsWithoutType = Omit<CalloutBaseProps, 'type'>;

function Note(props: CalloutPropsWithoutType) {
  return (
    <CalloutBase
      {...({ ...props, title: props.title ?? 'NOTE' } as CalloutProps)}
      type="note"
    />
  );
}

function Warning(props: CalloutPropsWithoutType) {
  return (
    <CalloutBase
      {...({ ...props, title: props.title ?? 'WARNING' } as CalloutProps)}
      type="warning"
    />
  );
}

function Danger(props: CalloutPropsWithoutType) {
  return (
    <CalloutBase
      {...({ ...props, title: props.title ?? 'DANGER' } as CalloutProps)}
      type="danger"
    />
  );
}

function Tip(props: CalloutPropsWithoutType) {
  return (
    <CalloutBase
      {...({ ...props, title: props.title ?? 'TIP' } as CalloutProps)}
      type="tip"
    />
  );
}

function Info(props: CalloutPropsWithoutType) {
  return (
    <CalloutBase
      {...({ ...props, title: props.title ?? 'INFO' } as CalloutProps)}
      type="info"
    />
  );
}

function Details(props: CalloutPropsWithoutType) {
  return <CalloutBase {...(props as CalloutProps)} type="details" />;
}

// For backwards compatibility
type CalloutType = 'note' | 'warning' | 'danger' | 'tip' | 'info' | 'details';

function Callout({
  type,
  ...props
}: CalloutBaseProps & {
  type: CalloutType;
}) {
  const defaultTitles: Record<Exclude<CalloutType, 'details'>, string> = {
    note: 'NOTE',
    warning: 'WARNING',
    danger: 'DANGER',
    tip: 'TIP',
    info: 'INFO',
  };
  return (
    <CalloutBase
      {...({
        ...props,
        type,
        title:
          type === 'details'
            ? props.title
            : (props.title ??
              defaultTitles[type as Exclude<CalloutType, 'details'>]),
      } as CalloutProps)}
    />
  );
}

export { Callout, Danger, Details, Info, Note, Tip, Warning };
