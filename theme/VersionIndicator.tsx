import { useLocation, useLang } from '@rspress/core/runtime';
import { useI18n } from '@/hooks/use-i18n';
import { useState, useEffect, useId } from 'react';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card';
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { useIfMobile } from '@/hooks/use-if-mobile';
import { ChevronDown } from 'lucide-react';

import { getLangPrefix, SITE_BASE_PREFIX } from '@route-config';
import versionJson from '@version-data';
import { versionNavigation } from './version-navigation';

const currentVersion = versionJson.current_version;
const {
  role,
  selected,
  series,
  guideLabel,
  menuSource,
  versions: menuVersions,
} = versionNavigation(
  currentVersion,
  SITE_BASE_PREFIX,
  versionJson.LYNX_VERSION,
);
const localVersions = versionJson.versions
  .filter((entry) => entry.docs_link)
  .map((entry) => entry.version_number);

const menuItemClassName =
  'relative flex w-full cursor-default select-none items-center justify-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground';

type VersionIndicatorProps = { isGuide: boolean };

export function VersionIndicator({ isGuide }: VersionIndicatorProps) {
  const t = useI18n();
  const { pathname } = useLocation();
  const route = pathname
    .replace(/^\/zh(?=\/|$)/, '')
    .replace(/\/index\.html$|\.html$/, '')
    .replace(/\/$/, '');
  if (
    route === '/versions' ||
    route === '/releases' ||
    route === '/blog' ||
    route.startsWith('/blog/')
  ) {
    return null;
  }
  const guideEntryLabel =
    role === 'archive'
      ? t(isGuide ? 'version.latest-guide' : 'version.latest-docs')
      : isGuide
        ? t('version.current-guide-series', { series })
        : t('version.current-docs');
  const label =
    role === 'archive'
      ? t('version.archived', { version: currentVersion })
      : isGuide
        ? guideLabel
        : role === 'mainline'
          ? guideEntryLabel
          : currentVersion;
  return (
    <VersionMenu
      label={label}
      guideEntryLabel={guideEntryLabel}
      nextDescription={
        isGuide && role === 'development'
          ? t('version.guide-examples-sdk', { series })
          : undefined
      }
    />
  );
}

function VersionMenu({
  label,
  guideEntryLabel,
  nextDescription,
}: {
  label: string;
  guideEntryLabel: string;
  nextDescription?: string;
}) {
  const descriptionId = useId();
  const langPrefix = getLangPrefix(useLang());
  const { pathname } = useLocation();
  const [versions, setVersions] = useState<string[]>(
    menuSource ? ['next'] : localVersions,
  );
  const [isOpen, setIsOpen] = useState(false);
  const isMobile = useIfMobile();

  useEffect(() => {
    if (!menuSource) return;
    const fetchVersions = async () => {
      try {
        const response = await fetch(menuSource);
        if (!response.ok) {
          throw new Error('Failed to fetch versions');
        }
        const data = await response.json();
        if (Array.isArray(data.versions)) {
          setVersions(
            data.versions.map(
              (item: { version_number: string }) => item.version_number,
            ),
          );
        }
      } catch (error) {
        console.error('Error fetching versions:', error);
      }
    };
    fetchVersions();
  }, []);

  const changeVersion = (version: string) => {
    setIsOpen(false);
    if (version === selected) return;

    const url = new URL(window.location.href);
    url.pathname = `/${version}${pathname}`;
    window.location.href = url.href;
  };

  const viewAllVersions = () => {
    setIsOpen(false);
    window.open(`${menuSource ? '/next' : ''}${langPrefix}/versions`, '_blank');
  };

  const t = useI18n();
  const versionMenu = (
    <div className="p-2" role="menu" aria-orientation="vertical">
      {menuVersions(versions).map((version) => (
        <button
          key={version}
          type="button"
          role="menuitem"
          aria-current={version === selected || undefined}
          aria-label={
            version === 'next' && nextDescription ? version : undefined
          }
          aria-describedby={
            version === 'next' && nextDescription ? descriptionId : undefined
          }
          className={cn(
            menuItemClassName,
            version === selected && 'bg-primary/10 text-primary',
          )}
          onClick={() => changeVersion(version)}
        >
          <span>
            {version === 'current' || (role === 'archive' && version === 'next')
              ? guideEntryLabel
              : version}
            {version === 'next' && nextDescription && (
              <span
                id={descriptionId}
                className="mt-0.5 block text-xs text-muted-foreground"
              >
                {nextDescription}
              </span>
            )}
          </span>
        </button>
      ))}
      <button
        type="button"
        role="menuitem"
        className={menuItemClassName}
        onClick={() => viewAllVersions()}
      >
        {t('all_versions')}
      </button>
    </div>
  );

  const trigger = (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-haspopup={isMobile ? 'dialog' : 'menu'}
      className="flex items-center rounded-md px-1.5 py-2 text-sm text-foreground hover:bg-accent -ml-1 -mb-1"
    >
      {label} <ChevronDown className="h-4 w-4 ml-1" strokeWidth={1.5} />
    </button>
  );

  return isMobile ? (
    <Drawer open={isOpen} onOpenChange={setIsOpen}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent>
        <div className="py-5 px-4 pb-7">{versionMenu}</div>
      </DrawerContent>
    </Drawer>
  ) : (
    <HoverCard
      openDelay={0}
      closeDelay={200}
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <HoverCardTrigger asChild>{trigger}</HoverCardTrigger>
      <HoverCardContent className="w-max min-w-28 p-0" align="start">
        {versionMenu}
      </HoverCardContent>
    </HoverCard>
  );
}
