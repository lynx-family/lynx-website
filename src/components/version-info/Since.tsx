import { Children, type ReactNode } from 'react';

import { cn } from '../../lib/utils';
import { Note } from '../Callout';
import './Since.css';
import { SinceIndicator } from './SinceIndicator';
import { UnreleasedSdkDetails } from './UnreleasedSdkDetails';
import { useSdkSince, type SdkSinceOptions } from './useSdkSince';

export interface SinceProps extends SdkSinceOptions {
  children?: ReactNode;
  format?: 'html' | 'markdown';
}

/** Section-level SDK requirements, with optional always-visible content. */
export function Since({ children, format = 'html', ...options }: SinceProps) {
  const requirement = useSdkSince(options);
  // Standalone MDX examples also run in Rspress's Markdown renderer.
  const renderMarkdown = import.meta.env.SSG_MD || format === 'markdown';
  if (!requirement) return <>{children}</>;
  const hasContent = Children.toArray(children).length > 0;

  // Local Markdown owns grouping independently of page-level output.
  if (renderMarkdown) {
    const content = (
      <>
        <p>{requirement.label}</p>
        {requirement.unreleased && (
          <UnreleasedSdkDetails notice={requirement.unreleased} />
        )}
        {children}
      </>
    );
    return hasContent ? <blockquote>{content}</blockquote> : content;
  }

  const indicator = requirement.hidden ? null : (
    <SinceIndicator
      {...requirement}
      variant={hasContent ? 'note' : 'compact'}
    />
  );
  if (!hasContent && !indicator) return null;

  return (
    <div
      className={cn(
        'sdk-since sdk-since--local',
        hasContent && 'sdk-since--note',
      )}
      role={hasContent ? 'note' : undefined}
    >
      {hasContent ? (
        <Note title="">
          <div className="flex flex-col gap-2">
            {indicator}
            <div className="sdk-since__body first:*:mt-0 last:*:mb-0">
              {children}
            </div>
          </div>
        </Note>
      ) : (
        indicator
      )}
    </div>
  );
}
