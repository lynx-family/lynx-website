import { useState } from 'react';

import { cn } from '../../lib/utils';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../ui/collapsible';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/tooltip';

import styles from './SinceIndicator.module.css';
import { UnreleasedSdkDetails } from './UnreleasedSdkDetails';
import type { UnreleasedSdkNotice } from './useSdkSince';

interface SinceIndicatorProps {
  label: string;
  unreleased: UnreleasedSdkNotice | null;
  variant: 'page' | 'compact' | 'note';
}

function SinceIcon({ glyph }: { glyph: 'lynx' | 'lynx-star' | 'star' }) {
  const viewBox = {
    lynx: '0 0 172 256',
    'lynx-star': '0 0 256 256',
    star: '124 10 128 128',
  }[glyph];
  return (
    <svg
      className={cn('sdk-since-indicator__icon', styles.icon)}
      viewBox={viewBox}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {glyph !== 'star' && (
        <path d="M64 22 V162 A24 24 0 0 0 88 186 H156 V234 H64 A48 48 0 0 1 16 186 V70 A48 48 0 0 1 64 22 Z" />
      )}
      {glyph !== 'lynx' && (
        <path d="M188 18 Q198.1 63.9 244 74 Q198.1 84.1 188 130 Q177.9 84.1 132 74 Q177.9 63.9 188 18 Z" />
      )}
    </svg>
  );
}

/** Shared HTML interaction; callers own its scope, styling and Markdown. */
export function SinceIndicator({
  label,
  unreleased,
  variant,
}: SinceIndicatorProps) {
  const [expanded, setExpanded] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const compact = variant === 'compact';
  const containerClass = cn('sdk-since-indicator max-w-full', styles[variant]);
  const capsuleClass = cn('sdk-since-indicator__capsule', styles.capsule);

  if (!unreleased) {
    return (
      <div className={containerClass}>
        <span className={capsuleClass}>
          {!compact && <SinceIcon glyph="lynx" />}
          <span>{label}</span>
        </span>
      </div>
    );
  }

  return (
    <Collapsible
      className={containerClass}
      open={expanded}
      onOpenChange={(open) => {
        setExpanded(open);
        setTooltipOpen(false);
      }}
    >
      <TooltipProvider delayDuration={150} skipDelayDuration={0}>
        <Tooltip open={!expanded && tooltipOpen} onOpenChange={setTooltipOpen}>
          <TooltipTrigger asChild>
            <CollapsibleTrigger
              aria-label={`${label}, ${unreleased.tooltip}`}
              className={cn(
                capsuleClass,
                'sdk-since-indicator__trigger',
                styles.trigger,
              )}
            >
              <SinceIcon glyph={compact ? 'star' : 'lynx-star'} />
              <span>{label}</span>
              <svg
                className={cn('sdk-since-indicator__chevron', styles.chevron)}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </CollapsibleTrigger>
          </TooltipTrigger>
          <TooltipContent
            className="sdk-since-indicator__tooltip max-w-[calc(100vw-24px)] border-0 bg-foreground px-[9px] py-[5px] text-xs leading-normal text-background motion-reduce:animate-none motion-reduce:data-[state=closed]:animate-none"
            side="top"
          >
            {unreleased.tooltip}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <CollapsibleContent
        className={cn(
          'sdk-since-indicator__content overflow-hidden',
          styles.content,
        )}
      >
        <UnreleasedSdkDetails
          notice={unreleased}
          className={cn('sdk-since-indicator__description', styles.description)}
        />
      </CollapsibleContent>
    </Collapsible>
  );
}
