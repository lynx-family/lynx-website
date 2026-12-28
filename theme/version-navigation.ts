import { sdkSeriesFromPin, type SiteRole } from '@/lib/versioning';

export function versionNavigation(
  current: string,
  role: SiteRole,
  pin: string,
) {
  const series = sdkSeriesFromPin(pin);
  const local = role === 'archive' || role === 'mainline';
  const selected = role === 'mainline' ? 'current' : current;
  return {
    role,
    selected,
    series,
    guideLabel: role === 'development' ? current : series,
    menuSource: local ? null : '/next/version.json',
    versions(versions: string[]) {
      const rows = [...new Set(versions)].filter(
        (v) =>
          v !== '3.2' &&
          v !== '3.3' &&
          (v === 'next' ? !local : /^\d+\.\d+$/.test(v)),
      );
      // Promotion can precede publication in the shared list.
      if (!rows.includes(selected))
        rows.splice(rows[0] === 'next' ? 1 : 0, 0, selected);
      // 'current' identifies the maintained docs: selected on mainline, linked from archives.
      if (role === 'archive') rows.unshift('current');
      return rows;
    },
    allVersionsPath(langPrefix: string, withBase: (path: string) => string) {
      const path = `${langPrefix}/versions`;
      if (role === 'mainline') return withBase(path);
      if (role === 'archive') return path;
      return `/next${path}`;
    },
    switchVersionUrl(version: string, pathname: string, href: string) {
      if (version === selected) return null;
      const url = new URL(href);
      // Rspress's pathname includes the locale but excludes the build mount.
      url.pathname =
        version === 'current' ? pathname : `/${version}${pathname}`;
      return url.href;
    },
  };
}
